import { isAxiosError } from 'axios'
import { useEffect, useRef, useState } from 'react'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { mediaKeys } from './announcement-format'
import type { AnnouncementAttachment } from './announcements.types'
import { checkFile, MAX_FILES, type FileKind } from './attachments'

/** Cỡ một mẩu, đúng bằng BE (UPLOAD_CHUNK_BYTES): file lớn gửi thành nhiều yêu cầu nhỏ để không vướng giới hạn của máy chủ trung gian. */
const CHUNK_BYTES = 4 * 1024 * 1024
/** Số mẩu gửi cùng lúc, tính chung mọi file đang tải. */
const MAX_PARALLEL = 3
const MAX_TRIES = 3

let active = 0
const waiting: (() => void)[] = []
async function withSlot<T>(run: () => Promise<T>): Promise<T> {
  if (active < MAX_PARALLEL) active++
  else await new Promise<void>((resolve) => waiting.push(resolve))
  try {
    return await run()
  } finally {
    const next = waiting.shift()
    if (next) next()
    else active--
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
/** Mất mạng hoặc máy chủ bận thì gửi lại; file bị từ chối thì thôi. */
const canRetry = (err: unknown) => isAxiosError(err) && (!err.response || err.response.status >= 500 || err.response.status === 429)

/** UUID; `crypto.randomUUID` không có khi mở app bằng http trên mạng nội bộ. */
function newId(): string {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b, i) =>
    (i === 6 ? (b & 0x0f) | 0x40 : i === 8 ? (b & 0x3f) | 0x80 : b).toString(16).padStart(2, '0'),
  ).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

/** Bề rộng, cao của ảnh / video để người xem không bị nhảy trang lúc tải. Trình duyệt không đọc được thì bỏ qua. */
function readDimensions(file: File, kind: FileKind): Promise<{ width: number; height: number } | undefined> {
  if (kind === 'file') return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const timer = setTimeout(() => done(0, 0), 5000)
    const done = (width: number, height: number) => {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
      resolve(width && height ? { width, height } : undefined)
    }
    if (kind === 'image') {
      const img = new Image()
      img.onload = () => done(img.naturalWidth, img.naturalHeight)
      img.onerror = () => done(0, 0)
      img.src = url
    } else {
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.onloadedmetadata = () => done(video.videoWidth, video.videoHeight)
      video.onerror = () => done(0, 0)
      video.src = url
    }
  })
}

async function uploadFile(file: File, kind: FileKind, signal: AbortSignal, onProgress: (ratio: number) => void) {
  const base = `/announcements/uploads/${newId()}`
  const sent: number[] = Array(Math.ceil(file.size / CHUNK_BYTES)).fill(0)
  const report = (index: number, bytes: number) => {
    sent[index] = bytes
    onProgress(Math.min(1, sent.reduce((a, b) => a + b, 0) / file.size))
  }
  const sendChunk = async (index: number) => {
    const part = file.slice(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES)
    for (let tries = 1; ; tries++) {
      try {
        await apiClient.put(`${base}/chunks/${index}`, part, {
          headers: { 'Content-Type': 'application/octet-stream' },
          signal,
          onUploadProgress: (e) => report(index, Math.min(e.loaded, part.size)),
        })
        return report(index, part.size)
      } catch (err) {
        if (signal.aborted || tries >= MAX_TRIES || !canRetry(err)) throw err
        await sleep(tries * 1000)
      }
    }
  }
  const dimensions = readDimensions(file, kind)
  await Promise.all(sent.map((_, i) => withSlot(() => sendChunk(i))))
  const body = { name: file.name, size: file.size, ...(await dimensions) }
  return (await apiClient.post<{ data: AnnouncementAttachment }>(`${base}/complete`, body, { signal })).data.data
}

export interface UploadItem {
  key: string
  kind: FileKind
  name: string
  size: number
  /** 0 tới 1. */
  progress: number
  error: string | null
  /** File vừa chọn từ máy; file đã có sẵn trên thông báo thì không có. */
  file: File | null
  /** Có = đã nằm trên máy chủ, gửi kèm thông báo được. */
  attachment: AnnouncementAttachment | null
  /** Đưa thẳng vào nội dung: xoá khỏi nội dung là bỏ hẳn (hoàn tác thì có lại), không rơi xuống danh sách đính kèm. */
  inline: boolean
}

const fromExisting = (a: AnnouncementAttachment, inline: boolean): UploadItem[] =>
  a.kind === 'link'
    ? []
    : [{ key: a.id, kind: a.kind, name: a.name, size: a.sizeBytes ?? 0, progress: 1, error: null, file: null, attachment: a, inline }]

/**
 * Các file đính kèm của form thông báo: chọn file nào tải lên ngay file đó, lúc bấm gửi chỉ còn gửi mã file. `content` là nội dung
 * đang soạn, để biết ảnh / video nào đang nằm trong nội dung.
 */
export function useAttachmentUploads(initial: AnnouncementAttachment[] = [], content = '') {
  const placed = mediaKeys(content)
  const [items, setItems] = useState<UploadItem[]>(() => initial.flatMap((a) => fromExisting(a, placed.has(a.id))))
  const active = items.filter((i) => !i.inline || placed.has(i.key))
  const [error, setError] = useState<string | null>(null)
  const running = useRef(new Map<string, AbortController>())
  useEffect(() => {
    const uploads = running.current
    return () => uploads.forEach((c) => c.abort())
  }, [])

  const patch = (key: string, change: Partial<UploadItem>) => setItems((old) => old.map((i) => (i.key === key ? { ...i, ...change } : i)))

  const start = async (key: string, file: File, kind: FileKind) => {
    const controller = new AbortController()
    running.current.set(key, controller)
    try {
      const attachment = await uploadFile(file, kind, controller.signal, (progress) => patch(key, { progress }))
      patch(key, { attachment, name: attachment.name, progress: 1 })
    } catch (err) {
      if (!controller.signal.aborted) patch(key, { error: getApiErrorMessage(err) })
      // Một mẩu hỏng thì dừng luôn các mẩu còn lại của file.
      controller.abort()
    } finally {
      running.current.delete(key)
    }
  }

  return {
    /** Mọi file từng chọn, kể cả file vừa bị xoá khỏi nội dung (còn hoàn tác được). */
    items,
    /** File nằm ở danh sách đính kèm cuối thông báo. */
    listed: active.filter((i) => !placed.has(i.key)),
    full: active.length >= MAX_FILES,
    /** Lỗi của lần thêm file gần nhất (sai loại, quá lớn, quá số lượng). */
    error,
    uploading: active.some((i) => !i.attachment && !i.error),
    failed: active.some((i) => i.error),
    /** Các file sẽ gửi, theo thứ tự, để so xem đã sửa gì chưa. */
    keys: active.map((i) => i.key),
    ids: active.flatMap((i) => i.attachment?.id ?? []),
    idOf: (key: string) => active.find((i) => i.key === key)?.attachment?.id ?? null,
    /** `toContent`: ảnh / video đưa vào nội dung, trả về mã của chúng để bên gọi đặt chỗ; file loại khác vẫn vào danh sách. */
    add(files: File[], toContent = false): string[] {
      if (!files.length) return []
      const checked = files.map((file) => ({ file, result: checkFile(file) }))
      const valid = checked.flatMap(({ file, result }) => ('kind' in result ? [{ file, kind: result.kind }] : []))
      const room = MAX_FILES - active.length
      const bad = checked.flatMap(({ result }) => ('error' in result ? [result.error] : []))
      setError(bad[0] ?? (valid.length > room ? `Đính kèm tối đa ${MAX_FILES} file` : null))
      const added = valid.slice(0, Math.max(0, room)).map(({ file, kind }) => ({ key: newId(), kind, file, inline: toContent && kind !== 'file' }))
      setItems((old) => [
        ...old,
        ...added.map((a) => ({ ...a, name: a.file.name, size: a.file.size, progress: 0, error: null, attachment: null })),
      ])
      for (const a of added) void start(a.key, a.file, a.kind)
      return added.filter((a) => a.inline).map((a) => a.key)
    },
    /** Đổi thứ tự: đưa `key` tới chỗ của `target`. */
    move(key: string, target: string) {
      setItems((old) => {
        const from = old.findIndex((i) => i.key === key)
        const to = old.findIndex((i) => i.key === target)
        if (from < 0 || to < 0 || from === to) return old
        const next = old.filter((i) => i.key !== key)
        next.splice(to, 0, old[from])
        return next
      })
    },
    remove(key: string) {
      running.current.get(key)?.abort()
      setItems((old) => old.filter((i) => i.key !== key))
      setError(null)
    },
    retry({ key, file, kind }: UploadItem) {
      if (!file) return
      patch(key, { error: null, progress: 0 })
      void start(key, file, kind)
    },
    clear() {
      setItems([])
      setError(null)
    },
  }
}

export type AttachmentUploads = ReturnType<typeof useAttachmentUploads>

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function parseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown }
    if (typeof body.detail === 'string') return body.detail
  } catch {
    // Fall through to status text.
  }
  return response.statusText || 'Request failed'
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers,
  })
  if (!response.ok) {
    throw new ApiError(response.status, await parseError(response))
  }
  if (response.status === 204) {
    return undefined as T
  }
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    return (await response.json()) as T
  }
  return undefined as T
}

export function uploadFiles(
  path: string,
  files: File[],
  onProgress: (loaded: number, total: number) => void,
): Promise<{ items: unknown[] }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', resourceUrl(path))
    xhr.withCredentials = true
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded, event.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as { items: unknown[] })
        } catch {
          resolve({ items: [] })
        }
        return
      }
      try {
        const body = JSON.parse(xhr.responseText) as { detail?: string }
        reject(new ApiError(xhr.status, body.detail || 'Upload failed'))
      } catch {
        reject(new ApiError(xhr.status, 'Upload failed'))
      }
    }
    xhr.onerror = () => reject(new ApiError(0, 'Upload failed'))
    const form = new FormData()
    files.forEach((file) => form.append('files', file))
    xhr.send(form)
  })
}

export function encodePath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/')
}

export function resourceUrl(path: string): string {
  const encoded = encodePath(path)
  return encoded ? `/api/resources/${encoded}` : '/api/resources'
}

export function rawUrl(path: string): string {
  return `/api/raw/${encodePath(path)}`
}

export function previewUrl(path: string, thumb = false): string {
  const base = `/api/preview/${encodePath(path)}`
  return thumb ? `${base}?thumb=true` : base
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = size / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`
}

export function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

export function parentPath(path: string): string {
  const parts = path.split('/').filter(Boolean)
  parts.pop()
  return parts.length ? `/${parts.join('/')}` : '/'
}

export function joinPath(base: string, name: string): string {
  const cleanBase = base === '/' ? '' : base.replace(/\/$/, '')
  return `${cleanBase}/${name}`.replace(/\/+/g, '/')
}

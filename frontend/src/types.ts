export type ThemePreference = 'light' | 'dark' | 'system'

export type Permissions = {
  admin: boolean
  create: boolean
  delete: boolean
  modify: boolean
  download: boolean
  rename: boolean
}

export type User = {
  id: number
  username: string
  scope: string
  theme: ThemePreference
  perm: Permissions
}

export type FileItem = {
  name: string
  path: string
  isDir: boolean
  size: number
  modified: string
  type: string
  extension: string
  items?: FileItem[]
  content?: string
  editable?: boolean
}

export type Share = {
  hash: string
  path: string
  hasPassword: boolean
  expiresAt: string | null
  createdAt: string
  url?: string
}

export type PublicShare = FileItem & {
  locked: boolean
  hasPassword?: boolean
  expiresAt?: string | null
  sharePath?: string
  hash?: string
}

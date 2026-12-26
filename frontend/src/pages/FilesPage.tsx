import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
  Menu,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder'
import DeleteIcon from '@mui/icons-material/Delete'
import DownloadIcon from '@mui/icons-material/Download'
import GridViewIcon from '@mui/icons-material/GridView'
import LinkIcon from '@mui/icons-material/Link'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import RefreshIcon from '@mui/icons-material/Refresh'
import SearchIcon from '@mui/icons-material/Search'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import ViewListIcon from '@mui/icons-material/ViewList'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, formatBytes, formatDate, joinPath, parentPath, previewUrl, rawUrl, resourceUrl } from '../api'
import { useAuth } from '../auth'
import FileIcon from '../components/FileIcon'
import type { FileItem } from '../types'

function currentFolder(pathname: string): string {
  if (pathname === '/' || pathname === '/files') return '/'
  const raw = pathname.replace(/^\/files/, '')
  return raw ? decodeURIComponent(raw) : '/'
}

export default function FilesPage() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const folder = currentFolder(location.pathname)
  const [listing, setListing] = useState<FileItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState<'list' | 'grid'>('list')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchItems, setSearchItems] = useState<FileItem[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [toast, setToast] = useState('')
  const [folderOpen, setFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [renameItem, setRenameItem] = useState<FileItem | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [shareItem, setShareItem] = useState<FileItem | null>(null)
  const [sharePassword, setSharePassword] = useState('')
  const [shareExpiry, setShareExpiry] = useState('')
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null)
  const [menuItem, setMenuItem] = useState<FileItem | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const items = searchItems ?? listing?.items ?? []
  const crumbs = useMemo(() => {
    const parts = folder.split('/').filter(Boolean)
    return [{ label: 'Home', path: '/' }, ...parts.map((part, index) => ({
      label: part,
      path: `/${parts.slice(0, index + 1).join('/')}`,
    }))]
  }, [folder])

  const load = async () => {
    setLoading(true)
    setError('')
    setSearchItems(null)
    setQuery('')
    try {
      const data = await api<FileItem>(resourceUrl(folder))
      setListing(data)
      setSelected([])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load folder')
      setListing(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [folder])

  const openItem = (item: FileItem) => {
    if (item.isDir) {
      navigate(item.path === '/' ? '/' : `/files${item.path}`)
      return
    }
    if (item.type === 'text') {
      navigate(`/edit${item.path}`)
      return
    }
    navigate(`/preview${item.path}`)
  }

  const uploadFiles = async (files: FileList | File[]) => {
    if (!user?.perm.create) return
    const form = new FormData()
    Array.from(files).forEach((file) => form.append('files', file))
    try {
      await api(resourceUrl(folder), { method: 'POST', body: form })
      setToast('Upload complete')
      await load()
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  const createFolder = async () => {
    const name = folderName.trim()
    if (!name) return
    try {
      await api(resourceUrl(joinPath(folder, name)), {
        method: 'POST',
        body: JSON.stringify({ isDir: true }),
      })
      setFolderOpen(false)
      setFolderName('')
      await load()
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not create folder')
    }
  }

  const rename = async () => {
    if (!renameItem) return
    const destination = joinPath(parentPath(renameItem.path), renameValue.trim())
    try {
      await api(resourceUrl(renameItem.path), {
        method: 'PATCH',
        body: JSON.stringify({ action: 'rename', destination }),
      })
      setRenameItem(null)
      await load()
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Rename failed')
    }
  }

  const removeSelected = async () => {
    const paths = selected.length ? selected : menuItem ? [menuItem.path] : []
    try {
      for (const path of paths) {
        await api(resourceUrl(path), { method: 'DELETE' })
      }
      setToast('Deleted')
      await load()
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const downloadSelected = async () => {
    const paths = selected.length ? selected : menuItem ? [menuItem.path] : []
    if (paths.length === 1) {
      window.location.href = rawUrl(paths[0])
      return
    }
    const response = await fetch('/api/raw/zip', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths }),
    })
    if (!response.ok) {
      setToast('Download failed')
      return
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'download.zip'
    link.click()
    URL.revokeObjectURL(url)
  }

  const createShare = async () => {
    if (!shareItem) return
    try {
      const share = await api<{ url: string }>('/api/shares', {
        method: 'POST',
        body: JSON.stringify({
          path: shareItem.path,
          password: sharePassword || null,
          expiresAt: shareExpiry ? new Date(shareExpiry).toISOString() : null,
        }),
      })
      const url = `${window.location.origin}${share.url}`
      await navigator.clipboard.writeText(url).catch(() => undefined)
      setToast(`Share created: ${url}`)
      setShareItem(null)
      setSharePassword('')
      setShareExpiry('')
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not create share')
    }
  }

  const runSearch = async () => {
    if (!query.trim()) {
      setSearchItems(null)
      return
    }
    setSearching(true)
    try {
      const data = await api<{ items: FileItem[] }>(`/api/search?q=${encodeURIComponent(query.trim())}`)
      setSearchItems(data.items)
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Search failed')
    } finally {
      setSearching(false)
    }
  }

  const onDrop = async (event: DragEvent) => {
    event.preventDefault()
    setDragOver(false)
    if (event.dataTransfer.files.length) {
      await uploadFiles(event.dataTransfer.files)
    }
  }

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5">Files</Typography>
          <Breadcrumbs sx={{ mt: 0.5 }}>
            {crumbs.map((crumb) => (
              <Link
                key={crumb.path}
                component="button"
                underline="hover"
                color="inherit"
                onClick={() => navigate(crumb.path === '/' ? '/' : `/files${crumb.path}`)}
              >
                {crumb.label}
              </Link>
            ))}
          </Breadcrumbs>
        </Box>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <TextField
            size="small"
            placeholder="Search files"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') runSearch()
            }}
            slotProps={{
              input: {
                startAdornment: <SearchIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />,
              },
            }}
          />
          <Button onClick={runSearch} disabled={searching}>
            Search
          </Button>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={view}
            onChange={(_event, value) => value && setView(value)}
          >
            <ToggleButton value="list">
              <ViewListIcon />
            </ToggleButton>
            <ToggleButton value="grid">
              <GridViewIcon />
            </ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Button startIcon={<RefreshIcon />} onClick={load}>
          Refresh
        </Button>
        {user?.perm.create && (
          <>
            <Button startIcon={<CreateNewFolderIcon />} onClick={() => setFolderOpen(true)}>
              New folder
            </Button>
            <Button variant="contained" startIcon={<UploadFileIcon />} onClick={() => fileInput.current?.click()}>
              Upload
            </Button>
          </>
        )}
        {user?.perm.download && (
          <Button startIcon={<DownloadIcon />} disabled={!selected.length} onClick={downloadSelected}>
            Download
          </Button>
        )}
        {user?.perm.delete && (
          <Button color="error" startIcon={<DeleteIcon />} disabled={!selected.length} onClick={removeSelected}>
            Delete
          </Button>
        )}
        <input
          ref={fileInput}
          hidden
          type="file"
          multiple
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            if (event.target.files) uploadFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </Stack>

      <Paper
        variant="outlined"
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        sx={{
          minHeight: 360,
          borderStyle: dragOver ? 'dashed' : 'solid',
          bgcolor: dragOver ? 'action.hover' : 'background.paper',
        }}
      >
        {loading ? (
          <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 360 }}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <Alert severity="error" sx={{ m: 2 }}>
            {error}
          </Alert>
        ) : items.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography variant="h6">This folder is empty</Typography>
            <Typography color="text.secondary">
              Upload files or create a folder to get started.
            </Typography>
          </Box>
        ) : view === 'list' ? (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>Name</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Size</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Modified</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {folder !== '/' && !searchItems && (
                <TableRow hover sx={{ cursor: 'pointer' }} onClick={() => navigate(parentPath(folder) === '/' ? '/' : `/files${parentPath(folder)}`)}>
                  <TableCell />
                  <TableCell colSpan={4}>..</TableCell>
                </TableRow>
              )}
              {items.map((item) => (
                <TableRow key={item.path} hover>
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={selected.includes(item.path)}
                      onChange={(event) => {
                        setSelected((current) =>
                          event.target.checked
                            ? [...current, item.path]
                            : current.filter((path) => path !== item.path),
                        )
                      }}
                    />
                  </TableCell>
                  <TableCell sx={{ cursor: 'pointer' }} onClick={() => openItem(item)}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <FileIcon item={item} />
                      <span>{item.name}</span>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                    {item.isDir ? '—' : formatBytes(item.size)}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{formatDate(item.modified)}</TableCell>
                  <TableCell align="right">
                    <IconButton
                      onClick={(event) => {
                        setMenuAnchor(event.currentTarget)
                        setMenuItem(item)
                      }}
                    >
                      <MoreVertIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: 1.5,
              p: 2,
            }}
          >
            {items.map((item) => (
              <Paper
                key={item.path}
                variant="outlined"
                sx={{ p: 1.5, cursor: 'pointer', position: 'relative' }}
                onClick={() => openItem(item)}
              >
                <Checkbox
                  size="small"
                  checked={selected.includes(item.path)}
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) => {
                    setSelected((current) =>
                      event.target.checked
                        ? [...current, item.path]
                        : current.filter((path) => path !== item.path),
                    )
                  }}
                  sx={{ position: 'absolute', top: 4, right: 4 }}
                />
                <Stack spacing={1} sx={{ alignItems: 'center', pt: 2 }}>
                  {item.type === 'image' ? (
                    <Box
                      component="img"
                      src={previewUrl(item.path, true)}
                      alt={item.name}
                      sx={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 1 }}
                    />
                  ) : (
                    <FileIcon item={item} fontSize="large" />
                  )}
                  <Typography variant="body2" noWrap sx={{ width: '100%', textAlign: 'center' }}>
                    {item.name}
                  </Typography>
                </Stack>
              </Paper>
            ))}
          </Box>
        )}
      </Paper>

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
        <MenuItem
          onClick={() => {
            if (menuItem) openItem(menuItem)
            setMenuAnchor(null)
          }}
        >
          Open
        </MenuItem>
        {user?.perm.download && (
          <MenuItem
            onClick={() => {
              if (menuItem) window.location.href = rawUrl(menuItem.path)
              setMenuAnchor(null)
            }}
          >
            Download
          </MenuItem>
        )}
        {user?.perm.rename && (
          <MenuItem
            onClick={() => {
              if (menuItem) {
                setRenameItem(menuItem)
                setRenameValue(menuItem.name)
              }
              setMenuAnchor(null)
            }}
          >
            Rename
          </MenuItem>
        )}
        <MenuItem
          onClick={() => {
            if (menuItem) setShareItem(menuItem)
            setMenuAnchor(null)
          }}
        >
          Share
        </MenuItem>
        {user?.perm.delete && (
          <MenuItem
            onClick={() => {
              removeSelected()
              setMenuAnchor(null)
            }}
          >
            Delete
          </MenuItem>
        )}
      </Menu>

      <Dialog open={folderOpen} onClose={() => setFolderOpen(false)} fullWidth>
        <DialogTitle>New folder</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Folder name"
            fullWidth
            value={folderName}
            onChange={(event) => setFolderName(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFolderOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={createFolder}>
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(renameItem)} onClose={() => setRenameItem(null)} fullWidth>
        <DialogTitle>Rename</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="New name"
            fullWidth
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRenameItem(null)}>Cancel</Button>
          <Button variant="contained" onClick={rename}>
            Save
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(shareItem)} onClose={() => setShareItem(null)} fullWidth>
        <DialogTitle>Share {shareItem?.name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Password (optional)"
              type="password"
              value={sharePassword}
              onChange={(event) => setSharePassword(event.target.value)}
            />
            <TextField
              label="Expires"
              type="datetime-local"
              value={shareExpiry}
              onChange={(event) => setShareExpiry(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShareItem(null)}>Cancel</Button>
          <Button variant="contained" startIcon={<LinkIcon />} onClick={createShare}>
            Create link
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast('')} message={toast} />
      {searchItems && (
        <Tooltip title="Clear search">
          <Button onClick={() => setSearchItems(null)}>Showing search results</Button>
        </Tooltip>
      )}
    </Stack>
  )
}

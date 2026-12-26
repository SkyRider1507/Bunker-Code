import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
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
  Typography,
} from '@mui/material'
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder'
import DeleteIcon from '@mui/icons-material/Delete'
import DownloadIcon from '@mui/icons-material/Download'
import DriveFileRenameOutlineIcon from '@mui/icons-material/DriveFileRenameOutline'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'
import GridViewIcon from '@mui/icons-material/GridView'
import LinkIcon from '@mui/icons-material/Link'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import RefreshIcon from '@mui/icons-material/Refresh'
import SearchIcon from '@mui/icons-material/Search'
import SelectAllIcon from '@mui/icons-material/SelectAll'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import ViewListIcon from '@mui/icons-material/ViewList'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  api,
  formatBytes,
  formatDate,
  joinPath,
  parentPath,
  previewUrl,
  rawUrl,
  resourceUrl,
  uploadFiles,
} from '../api'
import { useAuth } from '../auth'
import FileIcon from '../components/FileIcon'
import PageHeader from '../components/PageHeader'
import type { FileItem, Usage } from '../types'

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
  const [usage, setUsage] = useState<Usage | null>(null)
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
  const [upload, setUpload] = useState<{ loaded: number; total: number; count: number } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const items = searchItems ?? listing?.items ?? []
  const allSelected = items.length > 0 && items.every((item) => selected.includes(item.path))
  const someSelected = selected.length > 0 && !allSelected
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
      const nextUsage = await api<Usage>('/api/usage')
      setUsage(nextUsage)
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

  const toggleAll = () => {
    setSelected(allSelected ? [] : items.map((item) => item.path))
  }

  const startUpload = async (files: FileList | File[]) => {
    if (!user?.perm.create) return
    const list = Array.from(files)
    if (!list.length) return
    setUpload({ loaded: 0, total: list.reduce((sum, file) => sum + file.size, 0), count: list.length })
    try {
      await uploadFiles(folder, list, (loaded, total) => setUpload({ loaded, total, count: list.length }))
      setToast(list.length === 1 ? 'Upload complete' : `${list.length} files uploaded`)
      await load()
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUpload(null)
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
    if (!paths.length) return
    try {
      await api('/api/bulk-delete', { method: 'POST', body: JSON.stringify({ paths }) })
      setToast(paths.length === 1 ? 'Deleted' : `${paths.length} items deleted`)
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
      setSelected([])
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
      await startUpload(event.dataTransfer.files)
    }
  }

  const percent = upload && upload.total > 0 ? Math.round((upload.loaded / upload.total) * 100) : 0

  return (
    <Stack spacing={2.5}>
      <PageHeader
        icon={<FolderOpenIcon />}
        title="Files"
        description={
          usage
            ? `${usage.files} files · ${usage.folders} folders · ${formatBytes(usage.bytes)}`
            : 'Browse, upload, and share the files in this bunker.'
        }
      />

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Breadcrumbs>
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
          <Button startIcon={<SearchIcon />} onClick={runSearch} disabled={searching}>
            Search
          </Button>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={view}
            onChange={(_event, value) => value && setView(value)}
          >
            <ToggleButton value="list" aria-label="List view">
              <ViewListIcon />
            </ToggleButton>
            <ToggleButton value="grid" aria-label="Grid view">
              <GridViewIcon />
            </ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      </Stack>

      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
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
          <Button startIcon={<SelectAllIcon />} disabled={!items.length} onClick={toggleAll}>
            {allSelected ? 'Clear selection' : 'Select all'}
          </Button>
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
          {selected.length > 0 && <Chip size="small" label={`${selected.length} selected`} />}
          <input
            ref={fileInput}
            hidden
            type="file"
            multiple
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              if (event.target.files) startUpload(event.target.files)
              event.target.value = ''
            }}
          />
        </Stack>
      </Paper>

      {upload && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={1}>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2">
                Uploading {upload.count} {upload.count === 1 ? 'file' : 'files'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {percent}% · {formatBytes(upload.loaded)} of {formatBytes(upload.total)}
              </Typography>
            </Stack>
            <LinearProgress variant="determinate" value={percent} aria-label="Upload progress" />
          </Stack>
        </Paper>
      )}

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
          overflow: 'hidden',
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
            <FolderOpenIcon color="primary" sx={{ fontSize: 48, mb: 1 }} />
            <Typography variant="h6">This folder is empty</Typography>
            <Typography color="text.secondary">Upload files or create a folder to get started.</Typography>
          </Box>
        ) : view === 'list' ? (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onChange={toggleAll}
                    slotProps={{ input: { 'aria-label': 'Select all files' } }}
                  />
                </TableCell>
                <TableCell>Name</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Size</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Modified</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {folder !== '/' && !searchItems && (
                <TableRow
                  hover
                  sx={{ cursor: 'pointer' }}
                  onClick={() => navigate(parentPath(folder) === '/' ? '/' : `/files${parentPath(folder)}`)}
                >
                  <TableCell />
                  <TableCell colSpan={4}>..</TableCell>
                </TableRow>
              )}
              {items.map((item) => (
                <TableRow key={item.path} hover selected={selected.includes(item.path)}>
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
                      aria-label={`Actions for ${item.name}`}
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
              gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
              gap: 1.5,
              p: 2,
            }}
          >
            {items.map((item) => (
              <Paper
                key={item.path}
                variant="outlined"
                sx={{
                  p: 1.5,
                  cursor: 'pointer',
                  position: 'relative',
                  borderColor: selected.includes(item.path) ? 'primary.main' : 'divider',
                }}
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
          <FolderOpenIcon fontSize="small" sx={{ mr: 1 }} />
          Open
        </MenuItem>
        {user?.perm.download && (
          <MenuItem
            onClick={() => {
              if (menuItem) window.location.href = rawUrl(menuItem.path)
              setMenuAnchor(null)
            }}
          >
            <DownloadIcon fontSize="small" sx={{ mr: 1 }} />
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
            <DriveFileRenameOutlineIcon fontSize="small" sx={{ mr: 1 }} />
            Rename
          </MenuItem>
        )}
        <MenuItem
          onClick={() => {
            if (menuItem) setShareItem(menuItem)
            setMenuAnchor(null)
          }}
        >
          <LinkIcon fontSize="small" sx={{ mr: 1 }} />
          Share
        </MenuItem>
        {user?.perm.delete && (
          <MenuItem
            onClick={() => {
              removeSelected()
              setMenuAnchor(null)
            }}
          >
            <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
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
        <Button onClick={() => setSearchItems(null)}>Showing search results. Clear search</Button>
      )}
    </Stack>
  )
}

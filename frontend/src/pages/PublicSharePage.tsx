import { useEffect, useState, type FormEvent } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useParams } from 'react-router-dom'
import { api, encodePath, formatBytes } from '../api'
import FileIcon from '../components/FileIcon'
import type { FileItem, PublicShare } from '../types'

export default function PublicSharePage() {
  const { hash = '' } = useParams()
  const [path, setPath] = useState('')
  const [data, setData] = useState<PublicShare | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async (nextPath = path) => {
    setLoading(true)
    try {
      const query = nextPath ? `?path=${encodeURIComponent(nextPath)}` : ''
      const payload = await api<PublicShare>(`/api/public/shares/${hash}${query}`)
      setData(payload)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Share unavailable')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load('')
  }, [hash])

  const unlock = async (event: FormEvent) => {
    event.preventDefault()
    try {
      await api(`/api/public/shares/${hash}/unlock`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      })
      await load(path)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock share')
    }
  }

  const openItem = (item: FileItem) => {
    const shareRoot = data?.sharePath || '/'
    const relative =
      shareRoot === '/'
        ? item.path.replace(/^\//, '')
        : item.path.slice(shareRoot.replace(/\/$/, '').length).replace(/^\//, '')
    if (item.isDir) {
      setPath(relative)
      load(relative)
      return
    }
    window.location.href = `/api/public/shares/${hash}/raw/${encodePath(relative)}`
  }

  if (loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <CircularProgress />
      </Box>
    )
  }

  if (data?.locked) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', px: 2 }}>
        <Card sx={{ width: '100%', maxWidth: 420 }}>
          <CardContent>
            <Stack spacing={2} component="form" onSubmit={unlock}>
              <Typography variant="h5">Protected share</Typography>
              {error && <Alert severity="error">{error}</Alert>}
              <TextField
                label="Share password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <Button type="submit" variant="contained">
                Unlock
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    )
  }

  return (
    <Box sx={{ maxWidth: 880, mx: 'auto', p: { xs: 2, md: 4 } }}>
      <Stack spacing={2}>
        <Typography variant="h5">Shared files</Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {data && !data.isDir && (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={2}>
              <Typography>{data.name}</Typography>
              {data.type === 'image' && (
                <Box
                  component="img"
                  src={`/api/public/shares/${hash}/preview`}
                  alt={data.name}
                  sx={{ maxWidth: '100%' }}
                />
              )}
              {data.content && (
                <Box component="pre" sx={{ whiteSpace: 'pre-wrap' }}>
                  {data.content}
                </Box>
              )}
              <Button variant="contained" href={`/api/public/shares/${hash}/raw`}>
                Download
              </Button>
            </Stack>
          </Paper>
        )}
        {data?.isDir && (
          <Paper variant="outlined">
            <List>
              {(data.items ?? []).length === 0 && (
                <Box sx={{ p: 3 }}>
                  <Typography color="text.secondary">This shared folder is empty.</Typography>
                </Box>
              )}
              {(data.items ?? []).map((item) => (
                <ListItemButton key={item.path} onClick={() => openItem(item)}>
                  <ListItemIcon>
                    <FileIcon item={item} />
                  </ListItemIcon>
                  <ListItemText
                    primary={item.name}
                    secondary={item.isDir ? 'Folder' : formatBytes(item.size)}
                  />
                </ListItemButton>
              ))}
            </List>
            <Box sx={{ p: 2 }}>
              <Button href={`/api/public/shares/${hash}/raw/${encodePath(path)}`}>Download folder</Button>
            </Box>
          </Paper>
        )}
      </Stack>
    </Box>
  )
}

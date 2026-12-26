import { useEffect, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import DownloadIcon from '@mui/icons-material/Download'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, parentPath, previewUrl, rawUrl, resourceUrl } from '../api'
import type { FileItem } from '../types'

export default function PreviewPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const path = decodeURIComponent(location.pathname.replace(/^\/preview/, '') || '/')
  const [file, setFile] = useState<FileItem | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api<FileItem>(resourceUrl(path))
      .then((data) => {
        setFile(data)
        setError('')
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not preview file'))
      .finally(() => setLoading(false))
  }, [path])

  if (loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 240 }}>
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h5">{file?.name ?? 'Preview'}</Typography>
          <Typography color="text.secondary">{path}</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate(parentPath(path) === '/' ? '/' : `/files${parentPath(path)}`)}
          >
            Back to files
          </Button>
          <Button variant="contained" startIcon={<DownloadIcon />} href={rawUrl(path)}>
            Download
          </Button>
        </Stack>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {file && (
        <Paper variant="outlined" sx={{ p: 2, minHeight: 280 }}>
          {file.type === 'image' && (
            <Box component="img" src={previewUrl(path)} alt={file.name} sx={{ maxWidth: '100%' }} />
          )}
          {file.type === 'video' && (
            <Box component="video" src={previewUrl(path)} controls sx={{ width: '100%' }} />
          )}
          {file.type === 'audio' && <Box component="audio" src={previewUrl(path)} controls sx={{ width: '100%' }} />}
          {file.type === 'pdf' && (
            <Box component="iframe" src={previewUrl(path)} title={file.name} sx={{ width: '100%', height: '70vh', border: 0 }} />
          )}
          {file.type === 'text' && (
            <Box component="pre" sx={{ whiteSpace: 'pre-wrap', m: 0 }}>
              {file.content ?? 'No preview available.'}
            </Box>
          )}
          {file.type === 'blob' && (
            <Typography color="text.secondary">No inline preview for this file type. Download it to open locally.</Typography>
          )}
        </Paper>
      )}
    </Stack>
  )
}

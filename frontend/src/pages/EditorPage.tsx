import { useEffect, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Snackbar, Stack, TextField, Typography } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import SaveIcon from '@mui/icons-material/Save'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, parentPath, resourceUrl } from '../api'
import type { FileItem } from '../types'

export default function EditorPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const path = decodeURIComponent(location.pathname.replace(/^\/edit/, '') || '/')
  const [file, setFile] = useState<FileItem | null>(null)
  const [content, setContent] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    setLoading(true)
    api<FileItem>(resourceUrl(path))
      .then((data) => {
        setFile(data)
        setContent(data.content ?? '')
        setError('')
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not open file'))
      .finally(() => setLoading(false))
  }, [path])

  const save = async () => {
    setSaving(true)
    try {
      await api(resourceUrl(path), { method: 'PUT', body: JSON.stringify({ content }) })
      setError('')
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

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
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate(parentPath(path) === '/' ? '/' : `/files${parentPath(path)}`)}
          >
            Back to files
          </Button>
          <Typography variant="h5" sx={{ mt: 1 }}>
            {file?.name ?? 'Editor'}
          </Typography>
          <Typography color="text.secondary">{path}</Typography>
        </Box>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={save} disabled={saving || !file?.editable}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {!file?.editable && !error && (
        <Alert severity="info">This file is view-only because it is too large or not a text file.</Alert>
      )}
      <Snackbar open={saved} autoHideDuration={3000} onClose={() => setSaved(false)} message="File saved" />
      <TextField
        value={content}
        onChange={(event) => setContent(event.target.value)}
        multiline
        minRows={18}
        fullWidth
        disabled={!file?.editable}
        slotProps={{
          input: {
            sx: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', alignItems: 'flex-start' },
          },
        }}
      />
    </Stack>
  )
}

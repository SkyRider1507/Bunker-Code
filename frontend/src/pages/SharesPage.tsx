import { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteIcon from '@mui/icons-material/Delete'
import LinkIcon from '@mui/icons-material/Link'
import RefreshIcon from '@mui/icons-material/Refresh'
import { api, formatDate } from '../api'
import PageHeader from '../components/PageHeader'
import type { Share } from '../types'

export default function SharesPage() {
  const [shares, setShares] = useState<Share[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const data = await api<{ items: Share[] }>('/api/shares')
      setShares(data.items)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load shares')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const remove = async (hash: string) => {
    await api(`/api/shares/${hash}`, { method: 'DELETE' })
    await load()
  }

  return (
    <Stack spacing={2}>
      <PageHeader
        icon={<LinkIcon />}
        title="Shares"
        description="Links you created for other people."
        action={
          <Button startIcon={<RefreshIcon />} onClick={load}>
            Refresh
          </Button>
        }
      />
      {loading ? (
        <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : shares.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6">No share links yet</Typography>
          <Typography color="text.secondary">Create a share from the Files page.</Typography>
        </Paper>
      ) : (
        <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 640 }}>
            <TableHead>
              <TableRow>
                <TableCell>Path</TableCell>
                <TableCell>Link</TableCell>
                <TableCell>Password</TableCell>
                <TableCell>Expires</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shares.map((share) => {
                const url = `${window.location.origin}/share/${share.hash}`
                return (
                  <TableRow key={share.hash}>
                    <TableCell>{share.path}</TableCell>
                    <TableCell sx={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis' }}>{url}</TableCell>
                    <TableCell>{share.hasPassword ? 'Yes' : 'No'}</TableCell>
                    <TableCell>{share.expiresAt ? formatDate(share.expiresAt) : 'Never'}</TableCell>
                    <TableCell align="right">
                      <IconButton onClick={() => navigator.clipboard.writeText(url)}>
                        <ContentCopyIcon />
                      </IconButton>
                      <IconButton color="error" onClick={() => remove(share.hash)}>
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Paper>
      )}
    </Stack>
  )
}

import { useState, type FormEvent } from 'react'
import {
  Alert,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { api } from '../api'
import { useAuth } from '../auth'
import type { ThemePreference } from '../types'

export default function SettingsPage() {
  const { user, setTheme, refresh } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const savePassword = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setMessage('')
    try {
      await api('/api/me/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setMessage('Password updated')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password')
    }
  }

  return (
    <Stack spacing={3} sx={{ maxWidth: 560 }}>
      <Typography variant="h5">Settings</Typography>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Appearance</Typography>
          <FormControl fullWidth>
            <InputLabel>Theme</InputLabel>
            <Select
              label="Theme"
              value={user?.theme ?? 'system'}
              onChange={(event) => setTheme(event.target.value as ThemePreference)}
            >
              <MenuItem value="system">System</MenuItem>
              <MenuItem value="light">Light</MenuItem>
              <MenuItem value="dark">Dark</MenuItem>
            </Select>
          </FormControl>
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={{ p: 2 }} component="form" onSubmit={savePassword}>
        <Stack spacing={2}>
          <Typography variant="h6">Password</Typography>
          {message && <Alert severity="success">{message}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
          <TextField
            label="New password"
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            helperText="At least 8 characters"
            required
          />
          <Button type="submit" variant="contained">
            Update password
          </Button>
        </Stack>
      </Paper>
    </Stack>
  )
}

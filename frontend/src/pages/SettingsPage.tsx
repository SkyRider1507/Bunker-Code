import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DarkModeIcon from '@mui/icons-material/DarkMode'
import DeleteIcon from '@mui/icons-material/Delete'
import KeyIcon from '@mui/icons-material/Key'
import LightModeIcon from '@mui/icons-material/LightMode'
import LockIcon from '@mui/icons-material/Lock'
import PaletteIcon from '@mui/icons-material/Palette'
import PersonIcon from '@mui/icons-material/Person'
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness'
import SettingsIcon from '@mui/icons-material/Settings'
import { api, formatDate } from '../api'
import { useAuth } from '../auth'
import PageHeader from '../components/PageHeader'
import type { ApiToken, ThemePreference } from '../types'

type Section = 'account' | 'appearance' | 'tokens'

export default function SettingsPage() {
  const { user, setTheme, refresh } = useAuth()
  const [section, setSection] = useState<Section>('account')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [tokens, setTokens] = useState<ApiToken[]>([])
  const [tokenName, setTokenName] = useState('')
  const [freshToken, setFreshToken] = useState('')

  const loadTokens = async () => {
    const data = await api<{ items: ApiToken[] }>('/api/tokens')
    setTokens(data.items)
  }

  useEffect(() => {
    loadTokens().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load tokens'))
  }, [])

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

  const createToken = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      const created = await api<ApiToken>('/api/tokens', {
        method: 'POST',
        body: JSON.stringify({ name: tokenName }),
      })
      setFreshToken(created.token ?? '')
      setTokenName('')
      await loadTokens()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create token')
    }
  }

  const sections: { id: Section; label: string; icon: ReactNode }[] = [
    { id: 'account', label: 'Account', icon: <PersonIcon /> },
    { id: 'appearance', label: 'Appearance', icon: <PaletteIcon /> },
    { id: 'tokens', label: 'API tokens', icon: <KeyIcon /> },
  ]

  return (
    <Stack spacing={2.5}>
      <PageHeader
        icon={<SettingsIcon />}
        title="Settings"
        description="Your account, appearance, and API access."
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '220px minmax(0, 1fr)' },
          gap: { xs: 2, md: 4 },
          alignItems: 'start',
        }}
      >
        <List sx={{ bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: 'divider', py: 0.5, overflow: 'hidden' }}>
          {sections.map((item) => (
            <ListItemButton key={item.id} selected={section === item.id} onClick={() => setSection(item.id)}>
              <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          ))}
        </List>

        <Box sx={{ maxWidth: 640 }}>
          {section === 'account' && (
            <Stack spacing={2.5} component="form" onSubmit={savePassword}>
              <Box>
                <Typography variant="h6">Account</Typography>
                <Typography color="text.secondary">
                  Signed in as {user?.username}. {user?.scope ? `You can open /${user.scope}.` : 'You can open all files.'}
                </Typography>
              </Box>
              <Divider />
              <Typography sx={{ fontWeight: 600 }}>Change password</Typography>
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
              <Box>
                <Button type="submit" variant="contained" startIcon={<LockIcon />}>
                  Update password
                </Button>
              </Box>
            </Stack>
          )}

          {section === 'appearance' && (
            <Stack spacing={2}>
              <Box>
                <Typography variant="h6">Appearance</Typography>
                <Typography color="text.secondary">Choose how Bunker looks on this account.</Typography>
              </Box>
              <ToggleButtonGroup
                exclusive
                value={user?.theme ?? 'system'}
                onChange={(_event, value: ThemePreference | null) => {
                if (value) setTheme(value)
              }}
              >
                <ToggleButton value="system">
                  <SettingsBrightnessIcon sx={{ mr: 1 }} />
                  System
                </ToggleButton>
                <ToggleButton value="light">
                  <LightModeIcon sx={{ mr: 1 }} />
                  Light
                </ToggleButton>
                <ToggleButton value="dark">
                  <DarkModeIcon sx={{ mr: 1 }} />
                  Dark
                </ToggleButton>
              </ToggleButtonGroup>
            </Stack>
          )}

          {section === 'tokens' && (
            <Stack spacing={2} component="form" onSubmit={createToken}>
              <Box>
                <Typography variant="h6">API tokens</Typography>
                <Typography color="text.secondary">
                  Create a token to call the Bunker API from a script. Send it as Authorization: Bearer.
                </Typography>
              </Box>
              {error && <Alert severity="error">{error}</Alert>}
              {freshToken && (
                <Alert
                  severity="success"
                  action={
                    <IconButton color="inherit" onClick={() => navigator.clipboard.writeText(freshToken)}>
                      <ContentCopyIcon />
                    </IconButton>
                  }
                >
                  Copy this token now. It will not be shown again: {freshToken}
                </Alert>
              )}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  label="Token name"
                  value={tokenName}
                  onChange={(event) => setTokenName(event.target.value)}
                  required
                  fullWidth
                />
                <Button type="submit" variant="contained" startIcon={<KeyIcon />}>
                  Create token
                </Button>
              </Stack>
              {tokens.length === 0 ? (
                <Typography color="text.secondary">No API tokens yet.</Typography>
              ) : (
                tokens.map((token) => (
                  <Stack
                    key={token.id}
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: 'center', justifyContent: 'space-between', py: 1, borderBottom: 1, borderColor: 'divider' }}
                  >
                    <Box>
                      <Typography sx={{ fontWeight: 600 }}>{token.name}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {token.prefix}… · created {formatDate(token.createdAt)}
                      </Typography>
                    </Box>
                    <IconButton
                      color="error"
                      aria-label={`Delete ${token.name}`}
                      onClick={async () => {
                        await api(`/api/tokens/${token.id}`, { method: 'DELETE' })
                        await loadTokens()
                      }}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Stack>
                ))
              )}
            </Stack>
          )}
        </Box>
      </Box>
    </Stack>
  )
}

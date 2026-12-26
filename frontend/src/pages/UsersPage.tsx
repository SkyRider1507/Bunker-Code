import { useEffect, useState, type FormEvent } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import PersonAddIcon from '@mui/icons-material/PersonAdd'
import PeopleIcon from '@mui/icons-material/People'
import { api } from '../api'
import { useAuth } from '../auth'
import PageHeader from '../components/PageHeader'
import type { User, UserRole } from '../types'

const roles: { value: UserRole; title: string; detail: string }[] = [
  { value: 'admin', title: 'Administrator', detail: 'Can manage files and other people.' },
  { value: 'editor', title: 'Can edit files', detail: 'Can upload, change, share, and delete files.' },
  { value: 'viewer', title: 'Can only view', detail: 'Can open and download files, and cannot change them.' },
]

const emptyForm = {
  username: '',
  password: '',
  role: 'editor' as UserRole,
  access: 'all' as 'all' | 'folder',
  folder: '',
}

function roleLabel(role: UserRole | undefined): string {
  return roles.find((item) => item.value === role)?.title ?? 'Can edit files'
}

function accessLabel(scope: string): string {
  return scope ? `Only /${scope}` : 'All files'
}

export default function UsersPage() {
  const { user: current } = useAuth()
  const theme = useTheme()
  const mobile = useMediaQuery(theme.breakpoints.down('sm'))
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [pendingDelete, setPendingDelete] = useState<User | null>(null)
  const [form, setForm] = useState(emptyForm)

  const load = async () => {
    setLoading(true)
    try {
      const data = await api<{ items: User[] }>('/api/users')
      setUsers(data.items)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setOpen(true)
  }

  const openEdit = (user: User) => {
    setEditing(user)
    setForm({
      username: user.username,
      password: '',
      role: user.role ?? (user.perm.admin ? 'admin' : 'editor'),
      access: user.scope ? 'folder' : 'all',
      folder: user.scope,
    })
    setOpen(true)
  }

  const saveUser = async (event: FormEvent) => {
    event.preventDefault()
    const folder = form.access === 'folder' ? form.folder.trim().replace(/^\/+/, '') : ''
    if (form.access === 'folder' && !folder) {
      setError('Choose the folder this person can open.')
      return
    }
    try {
      if (editing) {
        await api(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            role: form.role,
            folder,
            password: form.password || undefined,
          }),
        })
      } else {
        await api('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            username: form.username,
            password: form.password,
            role: form.role,
            folder,
          }),
        })
      }
      setOpen(false)
      setForm(emptyForm)
      setMessage(editing ? 'User updated' : 'User created')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save user')
    }
  }

  const remove = async (id: number) => {
    try {
      await api(`/api/users/${id}`, { method: 'DELETE' })
      setMessage('User deleted')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete user')
    }
  }

  return (
    <Stack spacing={2.5}>
      <PageHeader
        icon={<PeopleIcon />}
        title="Users"
        description="Add someone, choose what they can do, and optionally limit them to one folder."
        action={
          <Button variant="contained" startIcon={<PersonAddIcon />} onClick={openCreate}>
            Add user
          </Button>
        }
      />
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="success">{message}</Alert>}
      {loading ? (
        <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }}>
          <CircularProgress />
        </Box>
      ) : mobile ? (
        <Stack spacing={1.5}>
          {users.map((user) => (
            <Paper key={user.id} variant="outlined" sx={{ p: 2 }}>
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box sx={{ minWidth: 0, pr: 1 }}>
                  <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{user.username}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {roleLabel(user.role)} · {accessLabel(user.scope)}
                  </Typography>
                </Box>
                <Stack direction="row" sx={{ flexShrink: 0 }}>
                  <IconButton aria-label={`Edit ${user.username}`} onClick={() => openEdit(user)}>
                    <EditIcon />
                  </IconButton>
                  <IconButton
                    color="error"
                    aria-label={`Delete ${user.username}`}
                    disabled={user.id === current?.id}
                    onClick={() => setPendingDelete(user)}
                  >
                    <DeleteIcon />
                  </IconButton>
                </Stack>
              </Stack>
            </Paper>
          ))}
        </Stack>
      ) : (
        <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
          <Table sx={{ minWidth: 640 }}>
            <TableHead>
              <TableRow>
                <TableCell>Person</TableCell>
                <TableCell>What they can do</TableCell>
                <TableCell>Which files</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id} hover>
                  <TableCell>
                    <Typography sx={{ fontWeight: 600 }}>{user.username}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={roleLabel(user.role)} color={user.role === 'admin' ? 'primary' : 'default'} />
                  </TableCell>
                  <TableCell>{accessLabel(user.scope)}</TableCell>
                  <TableCell align="right">
                    <IconButton aria-label={`Edit ${user.username}`} onClick={() => openEdit(user)}>
                      <EditIcon />
                    </IconButton>
                    <IconButton
                      color="error"
                      aria-label={`Delete ${user.username}`}
                      disabled={user.id === current?.id}
                      onClick={() => setPendingDelete(user)}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <form onSubmit={saveUser}>
          <DialogTitle>{editing ? `Edit ${editing.username}` : 'Add user'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ mt: 1 }}>
              {!editing && (
                <TextField
                  label="Username"
                  value={form.username}
                  onChange={(event) => setForm({ ...form, username: event.target.value })}
                  required
                />
              )}
              <TextField
                label={editing ? 'New password (optional)' : 'Password'}
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                helperText="At least 8 characters"
                required={!editing}
              />
              <FormControl>
                <Typography sx={{ fontWeight: 600, mb: 0.5 }}>What can they do?</Typography>
                <RadioGroup
                  value={form.role}
                  onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })}
                >
                  {roles.map((role) => (
                    <FormControlLabel
                      key={role.value}
                      value={role.value}
                      control={<Radio />}
                      label={
                        <Box>
                          <Typography>{role.title}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {role.detail}
                          </Typography>
                        </Box>
                      }
                    />
                  ))}
                </RadioGroup>
              </FormControl>
              <FormControl>
                <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Which files can they open?</Typography>
                <RadioGroup
                  value={form.access}
                  onChange={(event) => setForm({ ...form, access: event.target.value as 'all' | 'folder' })}
                >
                  <FormControlLabel value="all" control={<Radio />} label="All files" />
                  <FormControlLabel value="folder" control={<Radio />} label="Only one folder" />
                </RadioGroup>
              </FormControl>
              {form.access === 'folder' && (
                <TextField
                  label="Folder name"
                  placeholder="photos"
                  helperText="They will only see this folder and what is inside it. Example: photos"
                  value={form.folder}
                  onChange={(event) => setForm({ ...form, folder: event.target.value })}
                  required
                />
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              {editing ? 'Save' : 'Create'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)}>
        <DialogTitle>Delete {pendingDelete?.username}?</DialogTitle>
        <DialogContent>
          <Typography>They will no longer be able to sign in.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={async () => {
              if (!pendingDelete) return
              await remove(pendingDelete.id)
              setPendingDelete(null)
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}

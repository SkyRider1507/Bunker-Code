import { useState, type ReactNode } from 'react'
import {
  AppBar,
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import ApiIcon from '@mui/icons-material/Api'
import FolderIcon from '@mui/icons-material/Folder'
import LinkIcon from '@mui/icons-material/Link'
import LogoutIcon from '@mui/icons-material/Logout'
import MenuIcon from '@mui/icons-material/Menu'
import PeopleIcon from '@mui/icons-material/People'
import SettingsIcon from '@mui/icons-material/Settings'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

const drawerWidth = 260

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const theme = useTheme()
  const mobile = useMediaQuery(theme.breakpoints.down('md'))
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  const items = [
    { label: 'Files', path: '/', icon: <FolderIcon /> },
    { label: 'Shares', path: '/shares', icon: <LinkIcon /> },
    ...(user?.perm.admin ? [{ label: 'Users', path: '/users', icon: <PeopleIcon /> }] : []),
    { label: 'API', path: '/api-reference', icon: <ApiIcon /> },
    { label: 'Settings', path: '/settings', icon: <SettingsIcon /> },
  ]

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', bgcolor: 'background.paper' }}>
      <Toolbar sx={{ gap: 1 }}>
        <FolderIcon color="primary" />
        <Typography variant="h6" noWrap sx={{ fontWeight: 700 }}>
          Bunker
        </Typography>
      </Toolbar>
      <Divider />
      <List sx={{ flex: 1, px: 1 }}>
        {items.map((item) => {
          const selected =
            item.path === '/'
              ? location.pathname === '/' || location.pathname.startsWith('/files') || location.pathname.startsWith('/edit') || location.pathname.startsWith('/preview')
              : location.pathname.startsWith(item.path)
          return (
            <ListItemButton
              key={item.path}
              selected={selected}
              onClick={() => {
                navigate(item.path)
                setOpen(false)
              }}
              sx={{ borderRadius: 2, mb: 0.5 }}
            >
              <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          )
        })}
      </List>
      <Divider />
      <List sx={{ px: 1 }}>
        <ListItemButton
          onClick={async () => {
            await logout()
            navigate('/login')
          }}
          sx={{ borderRadius: 2 }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>
            <LogoutIcon />
          </ListItemIcon>
          <ListItemText primary="Sign out" secondary={user?.username} />
        </ListItemButton>
      </List>
    </Box>
  )

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="fixed" sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
        <Toolbar>
          {mobile && (
            <IconButton color="inherit" edge="start" aria-label="Open navigation" onClick={() => setOpen(true)} sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 700 }}>
            Bunker
          </Typography>
          <Typography variant="body2">{user?.username}</Typography>
        </Toolbar>
      </AppBar>
      {mobile ? (
        <Drawer open={open} onClose={() => setOpen(false)} ModalProps={{ keepMounted: true }}>
          <Box sx={{ width: drawerWidth }}>{drawer}</Box>
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          sx={{
            width: drawerWidth,
            [`& .MuiDrawer-paper`]: { width: drawerWidth, boxSizing: 'border-box', borderRightColor: 'divider' },
          }}
        >
          {drawer}
        </Drawer>
      )}
      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 3 }, width: '100%', maxWidth: 1280, minWidth: 0, overflowX: 'hidden' }}>
        <Toolbar />
        {children}
      </Box>
    </Box>
  )
}

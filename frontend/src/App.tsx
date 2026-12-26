import { useMemo } from 'react'
import { CssBaseline, ThemeProvider, createTheme, useMediaQuery } from '@mui/material'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth'
import AppShell from './components/AppShell'
import ApiPage from './pages/ApiPage'
import EditorPage from './pages/EditorPage'
import FilesPage from './pages/FilesPage'
import LoginPage from './pages/LoginPage'
import PreviewPage from './pages/PreviewPage'
import PublicSharePage from './pages/PublicSharePage'
import SettingsPage from './pages/SettingsPage'
import SharesPage from './pages/SharesPage'
import UsersPage from './pages/UsersPage'

function ThemedApp() {
  const { user, loading } = useAuth()
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  const preference = user?.theme ?? 'system'
  const mode = preference === 'system' ? (prefersDark ? 'dark' : 'light') : preference

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode,
          primary: { main: mode === 'dark' ? '#8ab4f8' : '#0b57d0' },
          secondary: { main: mode === 'dark' ? '#4dd0e1' : '#006978' },
          background: {
            default: mode === 'dark' ? '#10151c' : '#f3f6fb',
            paper: mode === 'dark' ? '#18202b' : '#ffffff',
          },
        },
        shape: { borderRadius: 14 },
        typography: {
          fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
          h5: { fontWeight: 700 },
        },
        components: {
          MuiButton: {
            defaultProps: { disableElevation: true },
            styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } },
          },
          MuiPaper: {
            styleOverrides: { root: { backgroundImage: 'none' } },
          },
          MuiAppBar: {
            styleOverrides: {
              root: {
                backgroundImage: 'none',
                backgroundColor: mode === 'dark' ? '#18202b' : '#0b57d0',
              },
            },
          },
        },
      }),
    [mode],
  )

  if (loading) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
      </ThemeProvider>
    )
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route path="/share/:hash" element={<PublicSharePage />} />
        <Route
          path="/*"
          element={
            user ? (
              <AppShell>
                <Routes>
                  <Route path="/" element={<FilesPage />} />
                  <Route path="/files/*" element={<FilesPage />} />
                  <Route path="/edit/*" element={<EditorPage />} />
                  <Route path="/preview/*" element={<PreviewPage />} />
                  <Route path="/shares" element={<SharesPage />} />
                  <Route path="/users" element={user.perm.admin ? <UsersPage /> : <Navigate to="/" replace />} />
                  <Route path="/api-reference" element={<ApiPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Routes>
    </ThemeProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ThemedApp />
    </AuthProvider>
  )
}

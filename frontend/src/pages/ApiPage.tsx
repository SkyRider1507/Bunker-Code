import { Box, Button, Chip, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import ApiIcon from '@mui/icons-material/Api'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import PageHeader from '../components/PageHeader'

const groups: { title: string; rows: { method: string; path: string; detail: string }[] }[] = [
  {
    title: 'Session',
    rows: [
      { method: 'POST', path: '/api/login', detail: 'Sign in and start a session' },
      { method: 'POST', path: '/api/logout', detail: 'End the current session' },
      { method: 'GET', path: '/api/me', detail: 'Read the signed-in account' },
      { method: 'PUT', path: '/api/me/password', detail: 'Change your password' },
      { method: 'PUT', path: '/api/me/theme', detail: 'Save the theme preference' },
      { method: 'GET', path: '/api/health', detail: 'Check that Bunker is running' },
    ],
  },
  {
    title: 'Files',
    rows: [
      { method: 'GET', path: '/api/resources/{path}', detail: 'List a folder or read a file' },
      { method: 'POST', path: '/api/resources/{path}', detail: 'Create a folder or upload files' },
      { method: 'PUT', path: '/api/resources/{path}', detail: 'Save a text file' },
      { method: 'PATCH', path: '/api/resources/{path}', detail: 'Rename, move, or copy' },
      { method: 'DELETE', path: '/api/resources/{path}', detail: 'Delete one file or folder' },
      { method: 'POST', path: '/api/bulk-delete', detail: 'Delete several paths at once' },
      { method: 'GET', path: '/api/search?q=', detail: 'Search file and folder names' },
      { method: 'GET', path: '/api/usage', detail: 'Count files, folders, and bytes' },
      { method: 'GET', path: '/api/checksum/{path}', detail: 'SHA-256 checksum of a file' },
      { method: 'GET', path: '/api/raw/{path}', detail: 'Download a file or a folder zip' },
      { method: 'POST', path: '/api/raw/zip', detail: 'Download selected paths as a zip' },
      { method: 'GET', path: '/api/preview/{path}', detail: 'Preview a file, or a thumbnail' },
    ],
  },
  {
    title: 'Users and tokens',
    rows: [
      { method: 'GET', path: '/api/users', detail: 'List accounts' },
      { method: 'POST', path: '/api/users', detail: 'Create an account with a role' },
      { method: 'GET', path: '/api/users/{id}', detail: 'Read one account' },
      { method: 'PUT', path: '/api/users/{id}', detail: 'Update role, folder, or password' },
      { method: 'DELETE', path: '/api/users/{id}', detail: 'Delete an account' },
      { method: 'GET', path: '/api/tokens', detail: 'List your API tokens' },
      { method: 'POST', path: '/api/tokens', detail: 'Create an API token' },
      { method: 'DELETE', path: '/api/tokens/{id}', detail: 'Revoke an API token' },
    ],
  },
  {
    title: 'Shares',
    rows: [
      { method: 'GET', path: '/api/shares', detail: 'List share links' },
      { method: 'POST', path: '/api/shares', detail: 'Create a share link' },
      { method: 'GET', path: '/api/shares/{hash}', detail: 'Read one share link' },
      { method: 'DELETE', path: '/api/shares/{hash}', detail: 'Delete a share link' },
      { method: 'GET', path: '/api/public/shares/{hash}', detail: 'Open a public share' },
      { method: 'POST', path: '/api/public/shares/{hash}/unlock', detail: 'Unlock a password share' },
      { method: 'GET', path: '/api/public/shares/{hash}/raw', detail: 'Download from a public share' },
      { method: 'GET', path: '/api/public/shares/{hash}/preview', detail: 'Preview a shared file' },
    ],
  },
]

export default function ApiPage() {
  return (
    <Stack spacing={2.5}>
      <PageHeader
        icon={<ApiIcon />}
        title="API"
        description="Every Bunker endpoint. Sign in with the session cookie, or send an API token."
        action={
          <Button variant="contained" href="/docs" target="_blank" startIcon={<OpenInNewIcon />}>
            Open interactive docs
          </Button>
        }
      />
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="body2" color="text.secondary">
          Browser requests use the signed-in session. Scripts can send <Box component="code">Authorization: Bearer bunker_…</Box>.
          Create a token in Settings. The OpenAPI schema is at <Link href="/openapi.json">/openapi.json</Link>.
        </Typography>
      </Paper>
      {groups.map((group) => (
        <Stack key={group.title} spacing={1}>
          <Typography variant="h6">{group.title}</Typography>
          <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 0 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Method</TableCell>
                  <TableCell>Path</TableCell>
                  <TableCell>What it does</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {group.rows.map((row) => (
                  <TableRow key={`${row.method}${row.path}`}>
                    <TableCell>
                      <Chip size="small" label={row.method} />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Box component="code">{row.path}</Box>
                    </TableCell>
                    <TableCell>{row.detail}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        </Stack>
      ))}
    </Stack>
  )
}

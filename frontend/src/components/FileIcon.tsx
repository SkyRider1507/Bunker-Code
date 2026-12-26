import AudioFileIcon from '@mui/icons-material/AudioFile'
import CodeIcon from '@mui/icons-material/Code'
import DescriptionIcon from '@mui/icons-material/Description'
import FolderIcon from '@mui/icons-material/Folder'
import FolderZipIcon from '@mui/icons-material/FolderZip'
import ImageIcon from '@mui/icons-material/Image'
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile'
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf'
import TableChartIcon from '@mui/icons-material/TableChart'
import VideoFileIcon from '@mui/icons-material/VideoFile'
import type { FileItem } from '../types'

const CODE = new Set(['js', 'ts', 'tsx', 'jsx', 'py', 'json', 'css', 'html', 'sh', 'yml', 'yaml', 'xml', 'sql'])
const SHEET = new Set(['csv', 'tsv'])
const ARCHIVE = new Set(['zip', 'tar', 'gz', 'tgz', '7z', 'rar'])

export default function FileIcon({ item, fontSize = 'medium' }: { item: FileItem; fontSize?: 'small' | 'medium' | 'large' }) {
  if (item.isDir) return <FolderIcon color="primary" fontSize={fontSize} />
  if (item.type === 'image') return <ImageIcon color="secondary" fontSize={fontSize} />
  if (item.type === 'video') return <VideoFileIcon color="secondary" fontSize={fontSize} />
  if (item.type === 'audio') return <AudioFileIcon fontSize={fontSize} />
  if (item.type === 'pdf') return <PictureAsPdfIcon color="error" fontSize={fontSize} />
  const extension = item.extension.replace(/^\./, '')
  if (ARCHIVE.has(extension)) return <FolderZipIcon fontSize={fontSize} />
  if (SHEET.has(extension)) return <TableChartIcon color="success" fontSize={fontSize} />
  if (CODE.has(extension)) return <CodeIcon color="primary" fontSize={fontSize} />
  if (item.type === 'text') return <DescriptionIcon fontSize={fontSize} />
  return <InsertDriveFileIcon fontSize={fontSize} />
}

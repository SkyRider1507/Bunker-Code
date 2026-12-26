import AudioFileIcon from '@mui/icons-material/AudioFile'
import DescriptionIcon from '@mui/icons-material/Description'
import FolderIcon from '@mui/icons-material/Folder'
import ImageIcon from '@mui/icons-material/Image'
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile'
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf'
import VideoFileIcon from '@mui/icons-material/VideoFile'
import type { FileItem } from '../types'

export default function FileIcon({ item, fontSize = 'medium' }: { item: FileItem; fontSize?: 'small' | 'medium' | 'large' }) {
  if (item.isDir) return <FolderIcon color="primary" fontSize={fontSize} />
  if (item.type === 'image') return <ImageIcon color="secondary" fontSize={fontSize} />
  if (item.type === 'video') return <VideoFileIcon fontSize={fontSize} />
  if (item.type === 'audio') return <AudioFileIcon fontSize={fontSize} />
  if (item.type === 'pdf') return <PictureAsPdfIcon color="error" fontSize={fontSize} />
  if (item.type === 'text') return <DescriptionIcon fontSize={fontSize} />
  return <InsertDriveFileIcon fontSize={fontSize} />
}

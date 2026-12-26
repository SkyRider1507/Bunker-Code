# Bunker

Bunker is a self-hosted file manager with a Material Design frontend and a Python backend. It lets you browse, upload, edit, preview, share, and manage files in a chosen directory.

It is a new implementation of the archived File Browser project.

## Features

- Sign-in with server-side sessions
- Folder browsing, search, list and grid views
- Upload, download, rename, copy, move, and delete
- Multi-select zip download
- Text editor for files under 10 MB
- Image, audio, video, PDF, and text previews
- Image thumbnails
- Simple user roles: administrator, can edit files, or can only view
- Optional limit to one folder, with all files as the default
- Public share links with optional password and expiry
- Upload progress, select all, and file-type icons
- Full HTTP API with session cookies or API tokens
- Light, dark, and system themes

Command execution and hooks are intentionally omitted.

## Local run

Python 3.11 or newer is required.

```bash
python3 -m pip install -r requirements.txt
python3 -m backend --root ./sample-files --data ./.data --host 127.0.0.1 --port 8741
```

Open `http://127.0.0.1:8741`. On first boot the console prints the `admin` password. You can also set `ADMIN_PASSWORD` before the first start.

The production UI is served from `frontend/dist`. To rebuild it:

```bash
cd frontend
npm install
npm run build
```

## Host the code on GitHub

The public repository is [SkyRider1507/Bunker-Code](https://github.com/SkyRider1507/Bunker-Code). The Pterodactyl egg defaults **Git Repo Address** to that URL, so a new server clones it during install. Change the variable if you fork the repository.

1. Import `pterodactyl/egg-bunker.json` into the Pterodactyl panel.
2. Create a server from that egg. Leave **Git Repo Address** as `https://github.com/SkyRider1507/Bunker-Code`, or point it at a fork.

The egg clones the repository into `/home/container/.app`, stores the database in `/home/container/.data`, and serves the rest of the server folder as the file root. Those hidden folders stay out of the file manager.

## Pterodactyl

1. In the panel, open **Admin → Nests**, choose a nest, and import the egg JSON.
2. Create a server with at least one allocation.
3. Set:
   - **Git Repo Address**: `https://github.com/SkyRider1507/Bunker-Code` (already the egg default)
   - **Git Branch**: optional branch name
   - **Admin Password**: optional first-boot password
4. Start the server. The console prints the login details and `Bunker listening`.
5. Open the allocation address in a browser and sign in.

The startup command must be a single program the Python yolk can execute. Do not start it with `cd` or `&&`. The egg uses:

```bash
/usr/local/bin/python /home/container/.app/run.py --root /home/container --data /home/container/.data --host 0.0.0.0 --port {{SERVER_PORT}}
```

If a server was created from an older copy of the egg, reimport the egg, replace the startup command with the line above, and reinstall the server. A restart alone keeps the old application files.

The runtime image is the official Python yolk `ghcr.io/pterodactyl/yolks:python_3.11`, which is Alpine. The install script uses `python:3.11-alpine` so compiled packages match that runtime. If the installed packages cannot be imported, startup reinstalls them with the container's own Python.

## Configuration

| Setting | Default | Purpose |
| --- | --- | --- |
| `--root` / `FILE_ROOT` | `./sample-files` | Directory shown in the file manager |
| `--data` / `DATA_DIR` | `./.data` | SQLite database and thumbnail cache |
| `--host` / `HOST` | `0.0.0.0` | Bind address |
| `--port` / `PORT` | `8741` | Listen port |
| `ADMIN_PASSWORD` | generated | First-boot admin password |
| `SESSION_HOURS` | `12` | Session lifetime |
| `MAX_UPLOAD_BYTES` | `536870912` | Per-file upload limit |

## API

Interactive docs are at `/docs`. The OpenAPI schema is at `/openapi.json`. Signed-in browser requests use the session cookie. Scripts can send `Authorization: Bearer` with a token created in Settings.

## Tests

```bash
python3 -m pytest tests -q
```

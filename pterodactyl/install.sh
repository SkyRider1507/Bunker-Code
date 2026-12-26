#!/bin/sh
# Bunker install script
# Server files: /mnt/server
# The default runtime image is Alpine, so packages must be installed on Alpine too.

set -eu

apk add --no-cache git

if [ -z "${GIT_ADDRESS:-}" ]; then
    echo "GIT_ADDRESS is required. Set it to the public GitHub repository URL."
    exit 1
fi

GIT_URL="${GIT_ADDRESS}"
case "${GIT_URL}" in
    *.git) ;;
    *) GIT_URL="${GIT_URL}.git" ;;
esac

mkdir -p /mnt/server/.data /mnt/server/.local/packages
APP_DIR="/mnt/server/.app"

if [ -d "${APP_DIR}/.git" ]; then
    echo "Updating existing application checkout"
    cd "${APP_DIR}"
    git fetch --all --prune
    if [ -n "${BRANCH:-}" ]; then
        git checkout "${BRANCH}"
        git pull --ff-only origin "${BRANCH}"
    else
        git pull --ff-only
    fi
else
    echo "Cloning ${GIT_ADDRESS}"
    rm -rf "${APP_DIR}"
    if [ -z "${BRANCH:-}" ]; then
        git clone "${GIT_URL}" "${APP_DIR}"
    else
        git clone --single-branch --branch "${BRANCH}" "${GIT_URL}" "${APP_DIR}"
    fi
fi

if [ ! -f "${APP_DIR}/requirements.txt" ]; then
    echo "requirements.txt was not found in the cloned repository."
    exit 1
fi

if [ ! -f "${APP_DIR}/frontend/dist/index.html" ]; then
    echo "frontend/dist is missing. Commit the production frontend build to the repository."
    exit 1
fi

echo "Installing Python dependencies into the server folder"
python -m pip install -U --target /mnt/server/.local/packages -r "${APP_DIR}/requirements.txt"

echo "Bunker install complete"

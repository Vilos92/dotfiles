#!/bin/sh

# Install SlimSnap, the screenshot app, in ~/Applications.
#
# Homebrew has no SlimSnap cask. The download URL has no version in it and
# always serves the latest disk image. The app updates itself after that.

set -eu

DOWNLOAD_URL='https://slimsnap.ai/download/mac'
APP_NAME='SlimSnap.app'
INSTALL_DIR="$HOME/Applications"

if [ "$(uname -s)" != 'Darwin' ]; then
  echo 'SlimSnap install supports macOS only.' >&2
  exit 1
fi

# The vendor ships no Intel build.
if [ "$(uname -m)" != 'arm64' ]; then
  echo 'SlimSnap supports Apple Silicon only.' >&2
  exit 1
fi

work_dir="$(mktemp -d)"
disk_image="$work_dir/SlimSnap.dmg"
mount_point="$work_dir/mount"
staged_app="$INSTALL_DIR/.$APP_NAME.staged"

cleanup() {
  if [ -d "$mount_point/$APP_NAME" ]; then
    hdiutil detach -quiet "$mount_point" || true
  fi
  rm -rf "$work_dir" "$staged_app"
}
trap cleanup EXIT

curl --proto '=https' --tlsv1.2 -fsSL -o "$disk_image" "$DOWNLOAD_URL"

mkdir "$mount_point"
hdiutil attach -quiet -nobrowse -readonly -noautoopen -mountpoint "$mount_point" "$disk_image"
if [ ! -d "$mount_point/$APP_NAME" ]; then
  echo "The SlimSnap disk image holds no $APP_NAME." >&2
  exit 1
fi

# Copy beside the destination, then swap, so a failed copy leaves the
# installed app untouched.
mkdir -p "$INSTALL_DIR"
rm -rf "$staged_app"
ditto "$mount_point/$APP_NAME" "$staged_app"
rm -rf "${INSTALL_DIR:?}/$APP_NAME"
mv "$staged_app" "$INSTALL_DIR/$APP_NAME"

echo "Installed $INSTALL_DIR/$APP_NAME"

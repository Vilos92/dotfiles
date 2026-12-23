#!/bin/sh

# Install or update LDtk, the 2D level editor, in ~/Applications.
#
# Homebrew has no LDtk cask. The macOS release is a zip that holds a disk
# image, and the app inside has only an ad hoc signature. curl sets no
# quarantine attribute, so Gatekeeper does not block the copied app.
#
# The same command installs and updates: it always fetches the latest release.

set -eu

RELEASE_URL='https://github.com/deepnight/ldtk/releases/latest/download/mac-distribution.zip'
APP_NAME='LDtk.app'
INSTALL_DIR="$HOME/Applications"

if [ "$(uname -s)" != 'Darwin' ]; then
  echo 'LDtk install supports macOS only.' >&2
  exit 1
fi

work_dir="$(mktemp -d)"
mount_point="$work_dir/mount"
staged_app="$INSTALL_DIR/.$APP_NAME.staged"

cleanup() {
  if [ -d "$mount_point/$APP_NAME" ]; then
    hdiutil detach -quiet "$mount_point" || true
  fi
  rm -rf "$work_dir" "$staged_app"
}
trap cleanup EXIT

curl --proto '=https' --tlsv1.2 -fsSL -o "$work_dir/ldtk.zip" "$RELEASE_URL"
unzip -q "$work_dir/ldtk.zip" -d "$work_dir/archive"

disk_image=''
for candidate in "$work_dir"/archive/*.dmg; do
  if [ -f "$candidate" ]; then
    disk_image="$candidate"
    break
  fi
done
if [ -z "$disk_image" ]; then
  echo 'The LDtk release archive holds no disk image.' >&2
  exit 1
fi

mkdir "$mount_point"
hdiutil attach -quiet -nobrowse -readonly -noautoopen -mountpoint "$mount_point" "$disk_image"
if [ ! -d "$mount_point/$APP_NAME" ]; then
  echo "The LDtk disk image holds no $APP_NAME." >&2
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

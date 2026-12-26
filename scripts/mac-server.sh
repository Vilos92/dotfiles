#!/bin/sh
# Prepare this Mac to accept ssh, mosh and Rex connections from other devices.
# Safe to re-run: each step checks before it changes anything.
#
# Run: sh scripts/mac-server.sh

set -eu

BREW_BIN="/opt/homebrew/bin"
SYSTEM_ZSHENV="/etc/zshenv"
# ssh runs remote commands with only /usr/bin:/bin:/usr/sbin:/sbin on PATH.
# Rex and mosh both look for their binaries there, so Homebrew must be added.
# ~/.zshenv cannot do it here: in this repo it is a stowed directory.
ZSHENV_LINE="export PATH=\"$BREW_BIN:\$PATH\""
SSH_PORT=22
REQUIRED_COMMANDS="mosh-server rex"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "mac-server.sh only supports macOS." >&2
  exit 1
fi

echo "==> Homebrew on the non-interactive PATH"
if grep -qxF "$ZSHENV_LINE" "$SYSTEM_ZSHENV" 2>/dev/null; then
  echo "    already in $SYSTEM_ZSHENV"
else
  echo "$ZSHENV_LINE" | sudo tee -a "$SYSTEM_ZSHENV" >/dev/null
  echo "    added to $SYSTEM_ZSHENV"
fi

echo "==> Remote Login (sshd)"
if nc -z -G 2 127.0.0.1 "$SSH_PORT" 2>/dev/null; then
  echo "    already on"
elif sudo systemsetup -setremotelogin on >/dev/null 2>&1; then
  echo "    turned on"
else
  # Recent macOS refuses this without Full Disk Access for the terminal.
  echo "    could not turn it on. Use System Settings > General > Sharing > Remote Login."
fi

echo "==> Server binaries"
missing=""
for cmd in $REQUIRED_COMMANDS; do
  if [ -x "$BREW_BIN/$cmd" ]; then
    echo "    $cmd: found"
  else
    echo "    $cmd: missing"
    missing="$missing $cmd"
  fi
done
if [ -n "$missing" ]; then
  echo "    Install them with: sh scripts/brews.sh (mosh, and the rex-app cask)"
fi

tailnet_name="$(tailscale status 2>/dev/null | awk 'NR == 1 { print $2 }' || true)"
host="${tailnet_name:-<tailnet-name>}"
user="$(id -un)"

cat <<EOF

==> Left for you
  1. Turn on Screen Sharing: System Settings > General > Sharing.
  2. From each client, install its key:
       ssh-copy-id $user@$host
  3. Add an alias pair to remote/.zshenv/post/remote.sh:
       alias ssh-<name>='ssh $user@$host'
       alias mosh-<name>='mosh --server=$BREW_BIN/mosh-server $user@$host'
  4. From any client with Rex, once:
       rex hosts add <name> ssh://$user@$host
EOF

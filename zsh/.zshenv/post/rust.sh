#!/bin/sh

# Homebrew's rustup is keg-only, so its rustc and cargo proxies are not linked
# into /opt/homebrew/bin. Newer installs also never create ~/.cargo/env.
_rustup_bin="/opt/homebrew/opt/rustup/bin"
case ":${PATH}:" in
*":${_rustup_bin}:"*) ;;
*) [ -d "$_rustup_bin" ] && PATH="${_rustup_bin}:${PATH}" && export PATH ;;
esac
unset _rustup_bin

# Older rustup-init installs, and binaries from `cargo install`.
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"

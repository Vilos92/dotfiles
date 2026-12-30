#!/bin/sh

if ! command -v stow > /dev/null 2>&1
then
  echo "stow could not be found, please run brews.sh"
  exit 1
fi

stow_dir="$(dirname "$(dirname "$0")")"

# ssh keeps the first value it reads for each option. Including the fragment
# last makes its settings defaults that any host block above can override.
# `Match all` is required: a bare Include after a Host block would apply only
# to that block's hosts.
ssh_include_block='Match all
  Include config.d/*'

# The ssh package supplies one file, ~/.ssh/config.d/greg.conf. ~/.ssh/config
# stays a local file, because tools write hosts into it and this repo is public.
#
# Both folders must exist before stow runs. Without ~/.ssh, stow folds it into
# a symlink to this repo and private keys land in the checkout. Without
# ~/.ssh/config.d, the same happens to every other fragment a machine adds.
prepare_ssh() {
  mkdir -p ~/.ssh/config.d
  chmod 700 ~/.ssh

  # Git does not record group or other write bits. A checkout made under
  # umask 002 leaves the fragment group-writable, and ssh refuses to read it.
  chmod go-w "$stow_dir/ssh/.ssh/config.d/greg.conf"

  # Any spelling of the Include counts, so a hand-written one is not doubled.
  if [ -f ~/.ssh/config ] &&
    grep -qiE '^[[:space:]]*include[[:space:]].*config\.d/' ~/.ssh/config; then
    return
  fi

  # A symlinked config belongs to another package or tool. Appending would
  # edit that link's target.
  if [ -L ~/.ssh/config ]; then
    echo "Your SSH config is a symlink, so it was left alone."
    echo "Add these lines to the end of its target:"
    echo "$ssh_include_block"
    return
  fi

  # Appending never truncates, so an interrupted run cannot lose local hosts.
  if [ -s ~/.ssh/config ]; then
    echo >> ~/.ssh/config
  fi
  echo "$ssh_include_block" >> ~/.ssh/config
  chmod go-w ~/.ssh/config
  echo "Appended the config.d Include to the end of your SSH config."
}

prompt_and_stow() {
  package="$1"

  printf "Do you want to stow %s? (y/n): " "$package"
  read -r answer

  case "$answer" in
    [Yy]* )
      # omp keeps sessions and credentials in ~/.omp. With ~/.omp/agent already
      # present, stow links only the rules/ and agents/ folders. Without it,
      # stow folds all of ~/.omp into a symlink to this repo.
      if [ "$package" = omp ]; then
        mkdir -p ~/.omp/agent
      fi
      # Without ~/.config/rex, stow folds it into a symlink to this public repo,
      # and anything written there lands in the checkout.
      if [ "$package" = rex ]; then
        mkdir -p ~/.config/rex
      fi
      if [ "$package" = ssh ]; then
        prepare_ssh
      fi
      stow -d "$stow_dir" -t ~/ "$package" &&
      echo "Successfully stowed $package.";
      # gtop's tabbed app needs these. Without Bun, gtop uses its simple view.
      if [ "$package" = zsh ] && command -v bun > /dev/null 2>&1; then
        bun install --cwd "$stow_dir/gtop" --frozen-lockfile
      fi
      ;;
    * )
      echo "Skipped stowing $package.";
      ;;
  esac
}

# If user passed a package name, only stow that package.
if [ "$#" -eq 1 ]; then
  prompt_and_stow "$1"
  exit 0
fi

prompt_and_stow alacritty
prompt_and_stow tmux
prompt_and_stow rex
prompt_and_stow zsh
prompt_and_stow nvim
prompt_and_stow vim
prompt_and_stow git

# Shared SSH client settings. ~/.ssh/config itself stays local.
prompt_and_stow ssh

# Dot files related to connecting to remote servers.
prompt_and_stow remote

# Mac productivity configurations.
prompt_and_stow mac-productivity

# Shared by every Mac Mini reached remotely (greg-zone and workhorse). Not for
# laptops: it replaces the macOS ssh-agent in every shell.
prompt_and_stow mini

# greg-zone Mac Mini only: backups, Hermes and the Woodpecker release agent.
prompt_and_stow mini-greg-zone

# Arch specific dotfiles.
prompt_and_stow arch

# dex task tracking for agents.
prompt_and_stow dex

# Claude Code CLAUDE.md, skills, commands, agents, rules and hooks (stow everywhere).
prompt_and_stow claude-md

# omp (Oh My Pi) agents and rules. The rules are symlinks into claude-md/.
prompt_and_stow omp

# Claude Code base settings (stow on non-front machines; front has its own superset).
prompt_and_stow claude-settings

# Cursor user config.
prompt_and_stow cursor

# Submodules for private dotfiles.
prompt_and_stow front

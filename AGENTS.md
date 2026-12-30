# Greg's Personal Environment Dotfiles

This is Greg's comprehensive personal environment setup for macOS, designed to work across multiple devices with machine-specific configurations where needed.

## Repository Structure

### Stow-Based Organization

This repository uses GNU Stow for dotfile management. Run `scripts/stow.sh` to interactively symlink configurations to your home directory.

**Stowable Directories:**

The list below is the set `scripts/stow.sh` offers, in the order it prompts:

- `alacritty/` - Terminal emulator config
- `tmux/` - Terminal multiplexer config
- `rex/` - Rex terminal multiplexer key bindings (see Rex below)
- `zsh/` - Shell configuration and aliases
- `nvim/` - Neovim editor config
- `vim/` - Vim editor config
- `git/` - Git configuration
- `ssh/` - Shared SSH client settings, as one fragment (see SSH config below)
- `remote/` - Remote server connection configs
- `mac-productivity/` - Mac productivity configurations (Alfred)
- `mini/` - Shared by every Mac Mini reached remotely (greg-zone and workhorse): the pinned ssh-agent. Not for laptops
- `mini-greg-zone/` - greg-zone Mac Mini only: backups, Hermes, the Woodpecker release agent
- `arch/` - Arch Linux specific configurations (sway init)
- `dex/` - dex task tracker profile and task store
- `claude-md/` - Claude Code `CLAUDE.md`, `skills/`, `commands/`, `agents/`, `rules/` and `hooks/` under `~/.claude` — **not** settings
- `claude-settings/` - Claude Code `~/.claude/settings.json` for non-work devices
- `omp/` - Oh My Pi (`omp`) subagents and rules under `~/.omp/agent` (see Agent definitions below)
- `cursor/` - Cursor permissions
- `front/` - Work laptop specific configurations (symlinked submodule). Its
  `coder/` folder is not stowed: it sets up Coder workspaces from the Mac over
  `coder ssh`. Read `front/coder/README.md` before changing anything there.

**`~/.claude/settings.json` comes from exactly one package.** `claude-settings/` and
`front/` both provide `.claude/settings.json`, so they are mutually exclusive: stow
refuses the second one with `existing target is stowed to a different package`. The work
MacBook takes it from `front/`; every other device takes it from `claude-settings/`.

There is no shared layer beneath the two, so **a preference that should hold everywhere
has to be written into both** — that is why, for example, `includeCoAuthoredBy` appears
twice. Claude Code has no user-level `settings.local.json`: that file exists only per
project, at `<project>/.claude/settings.local.json`. A setting needed on one machine either
goes in the package that machine stows or in that project's local file. Every non-work
device, the Mac Mini included, stows `claude-settings/`. Never keep a hand-edited
`~/.claude/settings.json` there.

`claude-md/` is unaffected by that split. It supplies no settings, so it stows alongside
either package. The exceptions are the hooks: their scripts live in
`claude-md/.claude/hooks/`, but their registration lives in `settings.json`, so each is
registered in **both** `claude-settings/` and `front/`.

`tmux-claude.sh` is one of those hooks. While Claude runs in a tmux session, it gives
that session a multi-line status bar (three windows per line, each labeled with its
Claude session title) and renames Claude's window to `repo:branch`. All of it is set as
tmux *session* options from the hook, never in `tmux/.tmux.conf`. `SessionEnd` unsets
them once no Claude is left in the session, so tmux without Claude behaves exactly as
`.tmux.conf` says. If Claude is killed without `SessionEnd` firing, the bar stays until
that tmux session ends.

**SSH config: the repo supplies a fragment, never `~/.ssh/config`.** The `ssh/`
package holds one file, stowed to `~/.ssh/config.d/greg.conf`. Each machine's
`~/.ssh/config` stays a local, unversioned file that ends with `Match all` and
`Include config.d/*`. This repo is public, and tools such as `coder config-ssh`
write hosts into `~/.ssh/config`, so a stowed `~/.ssh/config` would put
hostnames one `git add` from being published. Hosts, usernames and ports go in
the local file.

- **The fragment holds defaults, so it is included last.** ssh keeps the first
  value it reads for each option. A host block in the local file therefore
  overrides the fragment, for example to pin an older key exchange for one
  device. Keep the `Match all` line: a bare `Include` after a `Host` block
  applies only to that block's hosts.
- **Stow `ssh` only through `stow.sh`.** It creates `~/.ssh` and
  `~/.ssh/config.d` first and appends the `Include`. Without `~/.ssh`, stow
  folds the directory into a symlink to this repo, and private keys would be
  written into a public checkout. `.gitignore` ignores everything under `ssh/`
  except the fragment as a second guard.
- The fragment prefers hybrid post-quantum key exchange
  (`mlkem768x25519-sha256`). macOS needs that stated: Apple's
  `/etc/ssh/crypto/apple.conf` moves `ecdh-sha2-nistp256` ahead of OpenSSH's
  own post-quantum default. Check what a connection negotiated with
  `ssh -v <host> 2>&1 | rg 'kex: algorithm'`.
- Keep the `Match exec` guard around `KexAlgorithms`. OpenSSH older than 9.9
  does not know those names, and an unknown name fails every connection. The
  guard asks the first `ssh` on `PATH`, so a machine with two OpenSSH versions
  can get the wrong answer.
- `mini/.zshenv/init/ssh-agent.sh` relies on the fragment's
  `AddKeysToAgent` and `UseKeychain` lines, so stow `mini` only beside `ssh`.
  Keep it off laptops: it replaces the macOS ssh-agent, and any other agent, in
  every shell, and it drops a forwarded agent.
- The fragment sets no `IdentityFile`. Naming one replaces ssh's search of the
  default key files on every machine that stows the package.

**Rex: `rex/.config/rex/init.lua` holds only the tmux bindings worth keeping.** They
split, resize and focus panes, and reload the config. Everything else uses Rex's
defaults, such as `cmd+k` for the session picker in place of `gmux`.

- **The prefix is `ctrl+g` on every machine.** Rex captures it before the terminal
  does, so `ctrl+b` would block tmux on the Mac Mini.
- **Stow `rex` only through `stow.sh`.** It creates `~/.config/rex` first, so stow
  links the file and not the folder.
- Rex does not watch the file. After an edit, run `rex config check`, then
  `rex config reload` or press `ctrl+g` then `r`.

**`agent/` is a fourth `~/.claude` package, and the dangerous one.** It supplies
`sessions/`, `session-env/`, `backups/`, and `projects/` — live Claude Code state,
including agent memory files. `stow.sh` has never offered it, so whatever
created these links ran outside that script; they date from June 2026. `.gitignore` hides
`.claude/`, so nothing under it is version controlled and none of it shows in
`git status`. It is roughly 270 MB. **Never delete or "clean up" anything under
`agent/` — unlike every other package here, git cannot give it back.**

**Non-Stowable Directories:**

- `scripts/` - Standalone scripts, run with `sh scripts/<name>.sh`
- `agents-src/` - Source for the subagents that `scripts/gen-agents.sh` builds (see Agent definitions below)
- `greg-zone/` - Docker infrastructure and services (separate repository, but this AGENTS.md is responsible for documenting it)
- `gmux/` - Public tmux session switcher (separate repository: https://github.com/Vilos92/gmux)
- `gtop/` - Source and tests for the tabbed app that `gtop` opens (see Binary Commands below)
- `vocal-samples/` - Source and tests for the `vocal-samples` command (see Binary Commands below)
- `vocal-clips/` - Source and tests for the `vocal-clips` command (see Binary Commands below)
- `stitch-clips/` - Source and tests for the `stitch-clips` command (see Binary Commands below)

### Agent definitions (Claude Code and omp)

Greg uses two coding-agent harnesses: Claude Code and Oh My Pi (`omp`). Commands,
rules and subagents are shared between them wherever the formats allow.

| Kind | Source of truth | Claude Code reads | omp reads |
| --- | --- | --- | --- |
| Commands | `claude-md/.claude/commands/` | `~/.claude/commands/` | same folder, via its `claude` provider |
| Rules | `claude-md/.claude/rules/` | `~/.claude/rules/` (`paths:` only) | `~/.omp/agent/rules/`, symlinks back to `claude-md/` |
| Subagents | `agents-src/<name>/` | generated `~/.claude/agents/` | generated `~/.omp/agent/agents/` |

**Subagents are generated. Edit `agents-src/`, never the output.** Each agent has a
shared `body.md` and `shared.yml`, plus `claude.yml` and `omp.yml` for the frontmatter
only one harness reads. The two disagree on `tools:` (`Read` vs `read`) and `model:`
(`sonnet` vs `@task`), and omp ignores `.claude/agents` by design, so one file cannot
serve both. Run `sh scripts/gen-agents.sh` after editing. The `gen-agents` CI step fails
when the committed output is stale.

**Rules are one file for both harnesses.** omp reads `name`, `description`,
`condition` (regex triggers, checked while the model writes) and `scope`. Claude Code
reads only `paths` and silently ignores the rest. Both behaviors were tested
(2026-10-02). A new rule goes in `claude-md/.claude/rules/` with a relative symlink
beside it in `omp/.omp/agent/rules/`. Test omp's half with
`omp ttsr test --rule <file> --source tool --path a.ts '<snippet>'`.

Claude Code rules are guidance only. They never fire on a regex. The one rule that
needs enforcement there, comment punctuation, has a matching `PostToolUse` hook in
`claude-md/.claude/hooks/comment-punctuation.py`. Its patterns mirror the rules'
`condition` lists, so change them together.

**Stow `omp` only through `stow.sh`.** It creates `~/.omp/agent` first. Without that
directory, stow folds all of `~/.omp` into a symlink to this repo, and omp would write
its sessions and credentials into the checkout.

**omp reads `~/.claude/` only when three settings are on.** They live in each machine's
`~/.omp/agent/config.yml`, which is not version controlled, so set them once per machine:

```sh
omp config set enabledProviders '["claude"]'  # ~/.claude/CLAUDE.md, hooks, MCP, settings
omp config set skills.enableClaudeUser true   # ~/.claude/skills/
omp config set commands.enableClaudeUser true # ~/.claude/commands/
```

All three default to off. Without them omp silently ignores Greg's global `CLAUDE.md`,
skills and commands. It still reads a repo's own `CLAUDE.md` and `AGENTS.md`, which
makes the gap easy to miss inside this repo.

### Submodules

| Submodule | Visibility | Pulled |
| --- | --- | --- |
| `gmux/` | public | **automatically** on any clone |
| `front/` | private | opt-in |
| `greg-zone/` | private | opt-in |

`front` and `greg-zone` carry `update = none` in `.gitmodules`, so `git clone
--recurse-submodules` and `git submodule update --init` skip them while still
populating `gmux`. Bringing an opt-in submodule in needs an explicit `--checkout`:

```sh
git submodule update --init --checkout front
```

`gmux` is intentionally agnostic of this repo and contains nothing
machine-specific. Never add machine-specific paths to the `gmux/` submodule.

**Project roots come from config files, not the environment.** `tmux/.config/gmux/config`
is stowed to `~/.config/gmux/config` and lists `~/greg_projects`. Machine-specific
roots go in `~/.config/gmux/config.d/`, which gmux merges with the main file — that
is how the `front` package supplies the work-laptop root without two stow packages
fighting over one file.

This must not be an exported variable or a shell function. The `bind g
run-shell ...` binding in `tmux/.tmux.conf` invokes gmux from a bare `sh -c`
that sources no shell rc, where neither is visible (it inherits only the tmux
server's PATH, which is why the binding uses an absolute path, single-quoted so
`sh` rather than tmux expands it — tmux parses `${VAR}` itself and rejects the
`:-` default form).

Regressing this to an export "works" in an interactive shell and silently breaks
that binding.

### Binary Commands

Each stowable directory can include a `.local/bin/` directory that gets symlinked to `~/.local/bin/` via stow:

**Available Commands:**

- **mini-greg-zone:** `gbackup-lacie`, `gbackup-t7`, `gllama`, `hermes` (opens the Hermes TUI in a persistent tmux session named `hermes`), `hermes-chat` (opens the Hermes TUI in the current terminal with no tmux, for a Rex pane; see below)
- **alacritty:** `alacritty-theme`, `alacritty-theme-select`
- **zsh:** `compress-video-hevc`, `download-media`, `fuzzy-find`, `fuzzy-ripgrep`, `gtop`, `remux-video`, `vocal-samples`, `vocal-clips`, `stitch-clips`

`gtop` shows CPU, memory, swap, Docker and the top processes on a Mac. In a terminal
it opens a live view that refreshes every 3 seconds. `-i <seconds>` changes that, `-s`
forces the simple live view, and `-1` prints one snapshot. Piped, or with `-p` for
plain text, it always prints one snapshot. Things to know before changing it:

- **There are two live views, and one source of numbers.** `gtop` opens the tabbed app
  in `gtop/` (Bun, OpenTUI and Effect) when Bun and `gtop/node_modules` are both
  there. Otherwise it draws the simple view itself, so it works on a new Mac. The app
  reads `gtop --json` and never measures anything the script can, so fix a wrong
  number in the script. The one exception is use per core, which only the app shows.
- **`stow.sh` installs the app's packages** when it stows `zsh` and Bun is present. To
  do it by hand: `bun install --cwd gtop`.
- **The Effect and OpenTUI versions are pinned exactly.** `@effect/ui-opentui` is
  marked experimental, so any release can change its API. Run `bun run typecheck` and
  `bun run test` in `gtop/` after an upgrade.

- **The script uses only tools that ship with macOS**, and sets `PATH` to the system
  folders. It therefore works over ssh and in cron, and never picks up a Homebrew
  tool that prints a different format.
- **Process figures come from `top`, not `ps`.** `ps` reports resident memory,
  which leaves out compressed and swapped memory: it showed 0.8 GB for a virtual
  machine that `top` put at 8.2 GB.
- **In a terminal it draws in stages.** `top` needs two samples to measure CPU per
  process, about 2 seconds, so everything else is drawn first and the gaps are
  filled in place. Every stage must have the same number of lines, or the layout
  jumps. Piped and `-p` output prints only the finished frame.
- **Docker's memory is one virtual machine process.** Other apps use the same
  process name, so `gtop` checks which one has Docker's files open. The Docker
  section shows two different numbers: what the containers use, and what Docker has
  taken from macOS, which is often far more. It reads Docker Desktop's API socket
  with `curl`, and hides the section and the app's Docker tab when Docker is not
  installed.
- **Test Docker changes on greg-zone too.** It runs an older Docker than the laptops,
  and its containers have labels the laptops never see. Docker 28 leaves the
  container ID out of its stats reply, so the script takes the ID from the URL.
- **It is meant to stay open for days.** Anything kept between refreshes needs a limit,
  such as the graph columns and the containers that are gone. Containers can exit in
  the middle of a reading, so treat every field of a Docker reply as optional.
- **The history graphs are not saved.** They cover only the time the live view has been open.

`hermes-chat [-p <profile>] [--resume [<id>]] [hermes flags]` starts a new chat
by default. `--resume` with no value opens an `fzf` picker of that profile's
chats, as `claude --resume` does. Hermes itself demands a value there. Every
other flag goes to `hermes` unchanged. Things to know before changing it:

- **Rex status needs no plugin.** Hermes reports working, blocked and done to
  the terminal itself (OSC 7501, `app=hermes`), and the report passes through
  `docker exec -it`. Checked on Hermes 0.23.5 (2026-12-28). Do not mount the
  `rex` binary or socket into the container to get more. All four profiles
  share that container, the Slack bot included.
- **The script sets no Rex tab label.** Hermes puts the chat's title and a
  status mark in the terminal title, and a tab label hides that title.
  `rex window rename ""` returns a labeled tab to its automatic name.
- **The picker reads the last column of `hermes sessions list`** as the session
  ID, because that command has no JSON output. A layout change upstream breaks
  the picker and nothing else.
- Hermes's own picker, `hermes sessions browse`, is not used: it has no "new
  chat" row.
- Completion for the flags and profile names is in
  `mini-greg-zone/.zshenv/post/hermes.sh`. It is a `.sh` file so it loads after `compinit`.

`vocal-samples <audio file> <output dir>` separates a song with `audio-separator`
and cuts the vocal stem into one WAV per phrase. Its `zsh/` entry is a thin
wrapper that runs `vocal-samples/vocal_samples.py` with `uv`. The script declares
its own Python dependencies inline, so it needs only `uv`, `ffmpeg` and
`audio-separator` on `PATH`. Tests: `uv run --no-project --with numpy --with soundfile --with pytest pytest vocal-samples`.

Re-runs reuse `stems/`, so `--analyze` (gap lengths and per-setting sample counts)
and `--replace-samples` (re-split) take under a second. The `vocal-samples` skill in
`claude-md/.claude/skills/` uses both to tune settings for a specific track.

`vocal-clips extract <project> <output dir>` writes every clip in an Audacity
project (`.aup3` or `.aup4`) as its own WAV, one folder per track, and transcribes
each with `parakeet-mlx`. It reads the project's SQLite file read-only, so
Audacity can stay open; it never needs Audacity's scripting pipe, which Audacity 4
may not have. `vocal-clips apply <dir> <names.json>` then writes the clips into
`samples/` under LLM-chosen folder and file names, prepared for an Ableton
effects chain: high-passed at 80 Hz to cut room rumble, trimmed to the voice,
and leveled to -20 LUFS with a static gain. Each step has a flag to turn it off.
The `vocal-clips` skill in `claude-md/.claude/skills/` drives the naming. Same
`uv` wrapper pattern as `vocal-samples`; needs `uv` and `parakeet-mlx` on `PATH`.
Tests: `uv run --no-project --with numpy --with soundfile --with scipy --with pyloudnorm --with pytest pytest vocal-clips`.

`stitch-clips -o <out.mp4> <clip>...` joins overlapping video clips, such as
PlayStation captures, into one video. It takes clips in the order given, finds
each clip's opening audio inside the earlier clips, and cuts the earlier clip
where the later one starts. It leaves out a clip whose footage other clips
already cover. It appends a clip with no overlap after the clips before it and
reports "NO SEAM". `-n` prints the plan without rendering. Shell globs sort PSN
filenames (`<random>-<hex>-master_playlist.mp4`) out of order, so list clips
explicitly. PSN exports have a variable frame rate, so the render resamples to a
constant rate before trimming. Without that, frame numbers drift from timestamps
and each seam lands a frame off. Same `uv` wrapper pattern as `vocal-samples`.
Needs `uv` and `ffmpeg` on `PATH`. Tests:
`uv run --no-project --with numpy --with scipy --with pytest pytest stitch-clips`.

`gmux` and `attach-tmux-session` are the exception: they live in the public
`gmux/` submodule rather than a stow package, so `zsh/.zshrc` puts
`$GREG_DOTFILES_PATH/gmux/bin` on `$PATH` directly instead of symlinking them.

## Available Commands & Shortcuts

### Key Aliases

**File Operations (eza-based):**

- `ls` → `eza --color=always --group-directories-first --icons=always`
- `ll` → detailed list with permissions and icons
- `la` → long format with all files
- `lt` → tree view (2 levels)
- `lx` → extended detailed view with git info

**Navigation & Search:**

- `z` → zoxide smart directory jumping
- `ff` → `fuzzy-find` (custom fuzzy finder)
- `frg` → `fuzzy-ripgrep` (fuzzy search file contents)
- `fh` → `fuzzy-history` (fuzzy command history)
- `falias` → fuzzy search and execute aliases

**Development:**

- `v` → `nvim`
- `vl` → `nvim -c "normal '0"` (edit last file)
- `vtmp` → temporary nvim buffer
- `voil` → nvim with Oil file manager
- `vconfig` → edit nvim config
- `vdotfiles` → edit this dotfiles repo
- `vzshrc` → edit zsh configs
- `gwt <branch>` → `cd` to the worktree checked out for that branch

**Tmux:**

- `g` → `gmux` (custom tmux session manager)
- `tmux-switch` → switch tmux session
- `tmux-kill` → kill tmux session

**Docker:**

- `lzd` → `lazydocker` (TUI for docker)

**Remote Access:**

- `ssh-mini` → SSH to Mac Mini (requires Tailscale)
- `ssh-mini-hermes` → SSH to Mac Mini and attach the persistent Hermes TUI tmux session (detach with tmux prefix + d; survives disconnects)
- `mosh-mini` / `mosh-mini-hermes` → mosh variants of the two `ssh-mini` aliases, for when the link is laggy. Requires mosh on both ends
- `ssh-workhorse` / `mosh-workhorse` → SSH or mosh to the second Mac Mini, Tailscale name `gregs-mini-workhorse` (requires Tailscale)

**Utilities:**

- `kt` → `alacritty-theme-select` (change terminal theme)

### Scripts (scripts/)

**Setup & Installation:**

- `brews.sh` - Install all homebrew packages and applications (macOS)
- `pacs.sh` - Install packages for Arch Linux systems
- `stow.sh` - Interactively stow dotfile configurations
- `gen-agents.sh` - Build subagents for Claude Code and omp from `agents-src/` (`--check` for CI)
- `mac-server.sh` - Prepare a Mac to accept ssh, mosh and Rex connections, then print the manual steps left

**Code Quality:**

- `ruff.sh` - Python linting and formatting with ruff
- `stylua.sh` - Lua code formatting with stylua
- `shellcheck.sh` - Shell script linting with shellcheck
- `prettier.sh` - JavaScript/JSX code formatting with Prettier

## Docker Services (greg-zone/)

**Note:** The `greg-zone/` directory is a separate repository containing all Docker infrastructure and services. This AGENTS.md is responsible for documenting it as well.

### Service Management

All services are managed via `greg-zone/docker-services.sh`, which wraps docker-compose and provides:

- Unified service management (up, down, restart, logs, etc.)
- Prerequisite checking
- Service status and access information
- Comprehensive error handling

See `greg-zone/README.md` and `./docker-services.sh help` for full command reference.

### Service Overview

**Application Services:**

- **copyparty:** File sharing (port 3923/8080) - https://copyparty.greglinscheid.com
- **freshrss:** RSS reader (port 49153) - Tailscale-only at greg-zone:9002 (removed from Cloudflare Aug 2026 due to scraper traffic)
- **kiwix:** Offline content server (port 8473) - https://kiwix.greglinscheid.com
- **transmission:** Torrent client (port 9091)
- **prowlarr:** Indexer search (Tailscale :9009)
- **shelver:** Copies finished downloads into the Plex library for Hermes (no ports; `http://shelver:8080` on the `infrastructure` network only). See Shelver below.
- **hermes:** Hermes Agent dashboard (Tailscale :9010) — data under GregZone Vault/hermes. Runs two independent profiles (TUI + Slack bot); see Hermes Agent below before changing anything about it.
- **minecraft:** Minecraft Bedrock server (port 19132/udp) — **profile-gated; do not start unless Greg explicitly asks** (see Minecraft Profile below)
- **sparkify:** Slack/Spotify bot (no ports — Socket Mode, outbound only). Submodule at `greg-zone/sparkify`; see its `AGENTS.md`, and the `spotify-refresh-token` skill there for rotating `SPOTIFY_REFRESH_TOKEN`. Only ever run one instance, or Slack replies double.

**Monitoring Stack:**

- **prometheus:** Metrics collection (port 9090) — 200h retention, enforced by Prometheus itself
- **grafana:** Dashboards and visualization (port 3000)
- **loki:** Log aggregation (port 3100) — 7-day retention, enforced by the compactor and **not** by `retention_period` alone (see Log and Metric Retention below)
- **promtail:** Log shipping
- **alertmanager:** Alert routing (port 9093)
- **node-exporter:** System metrics (port 9100)
- **cadvisor:** Container metrics (port 8080)
- **docker-stats-exporter:** Docker stats exporter (port 8081). Also exports `container_healthy` for every container with a Docker healthcheck, which `ContainerUnhealthy` alerts on, so a new service's healthcheck pages without further wiring.
- **mc-monitor:** Minecraft server metrics (port 8082) — **profile-gated; do not start unless Greg explicitly asks.** Its Prometheus scrape job is commented out to match; leave it commented unless the profile is coming back up.

**Networking & Infrastructure:**

- **tailscale:** VPN mesh network. The three Tailscale services (`tailscale`, `tailscale-exit-node`, `typerion-staging`) are **temporarily pinned to `v1.106`**, the first release with a hybrid post-quantum (ML-KEM-768) WireGuard handshake. Docker Hub's `latest` tag still pointed at 1.104.7 on 2026-12-16, although Tailscale listed 1.106.6 as stable. Return all three to `latest` once that tag reaches 1.106 or newer. A link is post-quantum only when both peers run 1.106 or later, and an older peer falls back to the classical handshake without any warning.
- **typerion-staging:** Tailscale exit node; Typerion's staging Workers admit only this home's IP
- **typerion-staging-gate:** Keeps Typerion's staging WAF rule admitting this home's IP as it changes, and posts changes to Discord's infra channel. Runs `packages/infra/src/gate/watch.ts` from a read-only mount of `~/greg_projects/saturn`, so that checkout must exist and keep `packages/infra/`. Deleting the checkout crash-loops the container on its next start.
- **cloudflared:** Cloudflare tunnel for public access
- **caddy-tailscale:** Caddy reverse proxy for the Tailscale network (`greg-zone/caddy/Caddyfile.tailscale`)
- **caddy-cloudflared:** Caddy reverse proxy for the Cloudflare tunnel (`greg-zone/caddy/Caddyfile.cloudflare`). The tunnel's three ingress rules, set in the Cloudflare dashboard, target `http://caddy-cloudflared:80`, so renaming the container means changing those rules too. Kiwix's basic auth users live in the git-ignored `greg-zone/caddy/auth/kiwix-users.caddy` (bcrypt hashes from `caddy hash-password`). Without that file the proxy fails to load its config and every public site goes down, so `docker-services.sh` refuses `up` and `update` when it is missing. Caddy takes the real client address from `CF-Connecting-IP` only when the peer is `cloudflared`, which has the fixed address `172.19.0.11` on the `cloudflare` network. That address appears in both `docker-compose.yml` and `Caddyfile.cloudflare`, so change the two together.

Both proxies serve plain HTTP: Cloudflare terminates TLS for the public sites, and the tailnet ports are HTTP only. They write JSON access logs to stdout, which promtail's `docker` job ships to Loki unchanged. Query them with `{job="docker", container_name="caddy-cloudflared"} |= "http.log.access" | json`.

**Alerting & Webhooks:**

- **discord-webhook:** Discord webhook multiplexer (port 8083)
- **services-alert-monitor:** Monitors the Caddy proxies' access logs for copyparty, freshrss, kiwix and woodpecker
- **infrastructure-alert-monitor:** Monitors loki, prometheus, grafana, etc.
- **minecraft-alert-monitor:** Monitors minecraft server — **profile-gated; do not start unless Greg explicitly asks**

**Supporting Services:**

- **infra-redis:** Redis database for alert monitor state (port 6379)
- **infra-redis-commander:** Redis management UI (port 8084)
- **playit:** Minecraft server tunneling — **profile-gated; do not start unless Greg explicitly asks.** Keep `PLAYIT_SECRET_KEY` in `.env` so the tunnel reclaims the same address whenever it does come back. The top-level `playit` *network* is still defined and in use — promtail attaches to it — so do not remove it.
- **minecraft-backup:** Automated Minecraft backups — **profile-gated; do not start unless Greg explicitly asks**
- **woodpecker-server / woodpecker-agent:** Woodpecker CI (UI Tailscale-only at :9011; one instance serves any GitHub repo via per-repo opt-in in the UI). GitHub login uses a classic OAuth app (callback `http://greg-zone:9011/authorize`); webhooks arrive publicly at https://woodpecker.greglinscheid.com/api/hook through the Cloudflare tunnel (all other paths refused, except a `Disallow: /` robots.txt and a 404 on sitemap.xml — see Crawlers below). Agent runs pipeline steps as containers via the Docker socket — keep repos "untrusted" in Woodpecker unless privileged features are needed. Metrics scraped by Prometheus on internal port 9001. Pipeline step images that need extra tools are built locally on the Mini under `greg-zone/ci/` (e.g. `greg-zone/bun-git`, oven/bun + git) — they exist only in the host Docker daemon, so rebuild them after a `docker system prune -a` (see each Dockerfile).

### Minecraft Profile

The five Minecraft services — `minecraft`, `minecraft-backup`, `playit`,
`mc-monitor`, `minecraft-alert-monitor` — carry `profiles: ['minecraft']` in
`greg-zone/docker-compose.yml`, so a plain `docker-compose up -d` skips them.

**Do not bring these up unless Greg explicitly asks for Minecraft.** The gate is
deliberate, not an outage or a bug to fix. In particular:

- Never add `COMPOSE_PROFILES=minecraft` to a command on your own initiative.
- Never un-gate a service by deleting its `profiles:` key to "fix" something.
- An absent minecraft container, an empty `minecraft-monitoring` Grafana
  dashboard, and the commented-out `minecraft-monitor` scrape job are all the
  intended state. Leave them.

Every service definition and all world data stays intact, so returning is one
command whenever Greg does ask:

```sh
cd greg-zone && COMPOSE_PROFILES=minecraft ./docker-services.sh up
```

No change to `docker-services.sh` is needed — Compose reads `COMPOSE_PROFILES`
natively, so the existing `docker-compose -f docker-compose.yml up -d` honors it.
When re-enabling, also uncomment the `minecraft-monitor` scrape job in
`greg-zone/prometheus/prometheus.yml` and restart prometheus, or the Grafana
dashboard stays empty.

World data lives at `/Volumes/Wokyis M.2 SSD - Storage/Vaults/GregZone Vault/Minecraft/Jordania`
and `Jordania_backups`. Never touch either path — the profile change does not,
and neither should any cleanup.

### Crawlers and robots.txt

Every public site in `greg-zone/caddy/Caddyfile.cloudflare` serves a real
`User-agent: *` / `Disallow: /` robots.txt, and woodpecker answers
`/sitemap.xml` with 404. A served `Disallow: /` is the only signal that makes
a well-behaved crawler stop and stay stopped, so we always serve one — even on
sites that reject everything else.

Why serving beats blocking (RFC 9309): a 4xx robots.txt means "no rules exist,
crawl freely", and an unreachable robots.txt (a dropped connection, as
Caddy's `abort` produces) means "assume disallowed *for now*, retry later" — so a
blocked crawler never concludes anything; it just re-polls every hour or two,
indefinitely. Serving the `Disallow` is what ends the traffic.

Rules for editing these sites:

- Every site imports the `robots_disallow` snippet, including any new one.
- Keep `import robots_disallow` **before** `import bot_block`. Each snippet is
  a `handle` block, and Caddy runs the first `handle` that matches, so the
  order is what keeps the bot block from answering robots.txt with 403.
- Keep kiwix's `basic_auth` inside its final catch-all `handle` block. A 401
  is a 4xx, so gating robots.txt behind basic auth reads as "crawl freely".
- Never answer robots.txt with 403, 401, or `abort`.

`services_alert_monitor.py` treats `/robots.txt` and `/sitemap.xml` as
crawler-protocol requests and never fires a new-IP or suspicious-activity
alert for them, at any status — crawlers rotate IPs, so each visit would
otherwise page Discord. It also skips new-IP alerts for both edge-reject
statuses: 403 from the bot block, and 0 from `abort`, which Caddy logs when
it closes a connection without responding (woodpecker's catch-all and unknown
hostnames). Scanners
hitting *other* paths for 4xx/5xx are still caught by the suspicious-activity
rule.

### Hermes Agent

Hermes runs from the upstream `nousresearch/hermes-agent:latest` image, so
**almost nothing about it lives in this repo.** Its entire state — config,
skills, memories, plugins, credentials — is on the volume:

```
/Volumes/Wokyis M.2 SSD - Storage/Vaults/GregZone Vault/hermes   (host)
/opt/data                                                        (in container)
```

None of it is version controlled. Read it directly; the Mini is the host, so
no SSH hop is needed. Back up anything before editing it.

#### Profiles — separate homes

| Profile | `HERMES_HOME` | Used by |
| --- | --- | --- |
| default | `/opt/data` | the `hermes` TUI + cron jobs |
| hermes-slack | `/opt/data/profiles/hermes-slack` | the Sad Boyz Slack bot |
| fitness | `/opt/data/profiles/fitness` | Greg's hypertrophy coach (Discord `#hermes-fitness`) |
| nurse | `/opt/data/profiles/nurse` | baby-care helper for Greg and Cynthia (Discord `#hermes-nurse`); see below |

Each profile has its **own** `config.yaml`, `memories/`, `skills/`, `plugins/`,
`.env` and logs. A fix applied to one is not applied to another, and "Hermes
says X in the terminal but Y in Slack" is almost always this. Always confirm
which profile a report is about. Each Discord profile needs its **own** bot
token; two profiles on one token fight over the bot.

Every profile's gateway runs inside one multiplexed gateway (s6 service
`profile-gateways`). Restart one profile without touching the others, then
confirm it reconnected:

```sh
docker exec -u hermes hermes hermes -p <profile> gateway restart
rg "profile: <profile>|profile '<profile>'" "<volume>/hermes/logs/agent.log" | tail -3
```

Look for `✓ discord connected (profile: <profile>)` (or the profile's platform).

**Restart after every `config.yaml` or `.env` edit.** The multiplexer re-scans
a profile when its files change, and that re-scan can silently leave the
profile with `0 adapter(s) connected`: the bot looks online in the profile
list but ignores every message. Seen on `nurse` (2026-11-28) after a one-line
config edit. Restarting the whole container is rarely necessary and takes
every profile down.

#### Models — three, deliberately

Chat and tools run on `deepseek/deepseek-v4-flash` via OpenRouter (cheap, good
at agentic tool use). It is **text-only**, so anything involving images routes
elsewhere via narrow overrides in `config.yaml`:

| Job | Model | Cost |
| --- | --- | --- |
| Chat, tools, reasoning | `deepseek/deepseek-v4-flash` | ~$0.05/$0.10 per 1M |
| Read an image | `google/gemini-2.5-flash-lite` | ~$0.0002 per image |
| Make an image | `google/gemini-3.1-flash-lite-image` | ~$0.034 per image |

**Keep `image_gen.model` pinned.** Unpinned, the OpenRouter provider defaults to
`openai/gpt-5.4-image-2` at $8/$15 per 1M — roughly 100x the pinned model.

`plugins/image-quota` caps `image_generate` at 10/day (Pacific) in the Slack
profile, because the whole workspace can spend real money there. The default
profile is uncapped; it's only Greg. Vision is uncapped everywhere — at 171x
cheaper than generation, a cap would be guarding pennies.

#### Nous auth is dead on purpose — do not re-authenticate

`auth.json` in both profiles shows `invalid_grant` / `relogin_required` from
2026-08-12. **This is fine and must stay that way.** Nous auth only ever
provided Nous-hosted inference (unused — everything is OpenRouter) and a
managed tool gateway whose failure mode is nasty: when the token dies it
silently takes web search, web extract, vision and image generation with it
while chat keeps working, so nothing looks broken.

That is why all four now route around Nous entirely (see below). Running
`hermes auth` would reintroduce a dependency on a token that can die silently,
and fix nothing.

#### Web tools are local, not hosted

- **Search** — `ddgs` (free DuckDuckGo, no key). The package is an optional dep
  the image doesn't ship, and it must live in the image venv rather than
  `/opt/data/lazy-packages`, because the provider runs each search in a child
  process that doesn't inherit the lazy-path activation.
  `container-init/04-install-ddgs` reinstates it on every boot, since a
  `docker pull` wipes it.
- **Extract** — `direct-fetch`, a local plugin (`plugins/web-fetch/`). Plain
  HTTP GET with browser-like headers. It has an **SSRF guard that must stay**:
  unlike the hosted backends, it runs inside the container, which is on the
  `infrastructure` and `tailscale` networks — `grafana` resolves from there.
  Without it, anyone in Slack could read greg-zone internals by asking Hermes
  to summarise a link.

It cannot read JavaScript-rendered pages or anything behind a login wall. That
is a known limit, not a bug to chase.

#### Local plugins (all under `<HERMES_HOME>/plugins/`, durable)

Only plugins listed in `plugins.enabled` in that profile's `config.yaml` load.

| Plugin | Profile | Does |
| --- | --- | --- |
| `slack-identity` | slack | Injects the verified Slack sender ID; exposes `sparkify_stats` |
| `web-fetch` | both | The `direct-fetch` extract backend |
| `output-tidy` | slack | Strips dangling `![alt]()` embeds — Slack uploads images as real attachments |
| `image-quota` | slack | The 10/day `image_generate` cap |
| `drop-app` | slack | "Drop an app": one-file micro-apps deployed to ephemeral public URLs (see below) |
| `prowlarr` | default | Release search + Transmission handoff (see below) |
| `shelver` | default | Files finished downloads into the media library through the Shelver service (see below) |

#### Prowlarr search and Transmission handoff (default profile)

`plugins/prowlarr/` gives the TUI two tools. `prowlarr_search` queries Prowlarr
(`PROWLARR_API_KEY` in the container env), reads saved custom filter ID 2
(">= H.265 + 1080p") and applies it client-side — Prowlarr's search API ignores
`customFilterId` — then ranks availability-tier first, quality second, seeds
last. Availability is deliberately a *threshold*: past ~25 seeds, extra seeds
count for nothing and source quality (BluRay > WEB-DL > WEBRip > HDTV; theater
captures pinned to the bottom regardless of seeds) plus 10-bit/HDR/audio tags
and size fit decide. Season packs skip the movie size curve (per-episode size
is what matters) and are labeled so the model judges them accordingly. Hermes
surfaces the top options with trade-offs and recommends; Greg makes the call.

`prowlarr_send_to_transmission` then sends the chosen candidate **by infohash
only** — the plugin looks the magnet up in its own in-process cache from the
last search, so the model never relays magnet text. It authenticates to
Transmission RPC at `tailscale:9004/transmission/rpc` (same Caddy route
Prowlarr's own download client uses at `127.0.0.1:9004`) with user `greg` and
`TRANSMISSION_PASSWORD` from the container env.

Hard-won rule: **only ever hand Transmission a resolved `magnet:` URI or
base64 metainfo, never Prowlarr's HTTP `/download?apikey=...` URL.** Prowlarr's
`magnetUrl` field *is* that HTTP URL; it must be resolved (one redirect-only
GET) first. Given an HTTP URL as `filename`, Transmission fetches it
synchronously from the exit-node netns where `tailscale` doesn't resolve, so
the RPC call stalls to ReadTimeout/504 while small synthetic magnets work —
that asymmetry burned a whole debugging session before the cause was found.

#### Shelver: filing finished downloads (default profile)

Greg asks Hermes, usually in the chat that started the download, to move a
finished torrent into his media. Hermes has no mount of the media drive and
must never get one. It calls **Shelver** (`greg-zone/shelver/`), a small
Python service that holds the only mounts:

| Mount | Host path | Access |
| --- | --- | --- |
| `/downloads` | `GregZone Vault/torrent/complete` on the Wokyis drive | read-only |
| `/library/movies` | `/Volumes/T7/Vaults/Local Vault/media/movies` | read-write |
| `/library/shows` | `/Volumes/T7/Vaults/Local Vault/media/shows` | read-write |

Shelver only adds. No code path deletes, renames or replaces anything in the
library, and a copy never touches the download, so Transmission keeps seeding.
Keep it that way: a "move" or "cleanup" endpoint would remove the reason the
service exists. Nothing is automatic either. Shelver acts only when called.

Endpoints: `GET /downloads`, `GET /find?q=`, `GET /library?path=`,
`POST /copy`, `GET /history`, `GET /health`. Every reply has a `text` field
written for the model, and a refusal says what to do next. The Hermes plugin
(`plugins/shelver/` on the hermes volume, four `shelver_*` tools) returns that
text unchanged, so **change wording and rules in `shelver.py`, where the tests
are, not in the plugin.** The working order Hermes follows is in the default
profile's `SOUL.md` under "Shelving finished downloads".

What a copy enforces, each covered by a test in `test_shelver.py`:

- The destination is `movies/Title (Year)`, `shows/Show` or
  `shows/Show/<season folder>`. It is the folder the files land in, and files
  keep their release names.
- A new movie or show folder needs `"create"`. A name that resembles an
  existing folder is refused until each similar name is listed in
  `"not_duplicate_of"`. The same title in other punctuation is refused outright.
- Season folders are named differently per show (`Season 2`, `S02`, a release
  name), so Shelver reads the season number from the name. It refuses a second
  folder for a season, an episode sent to the wrong season, and a second
  release of an episode the show already has.
- An existing movie folder that holds a video gets no second copy.
- A download with no video is refused as not media. Samples, `.txt`, `.exe`
  and similar files stay behind.
- Files are written under a temporary name and revealed together, so Plex
  never sees a partial file. A failed copy removes only its own temporary
  files.
- An empty library root means the drive is not mounted, and every call is
  refused.

Things that look like bugs and are not:

- **There is no free-space check.** Docker Desktop reports the internal disk's
  free space for every bind mount (checked 2026-12-27), so a check would
  measure the wrong disk.
- **The three bind mounts use the long form with `create_host_path: false`.**
  With a drive unplugged the container fails to start. The short form would
  create the folder on the internal disk and copy into it.
- **T7 is exFAT.** It has no hard links, which is why this is a copy and the
  download takes space twice until the torrent is removed. Names compare
  without case, which is why Shelver demands the exact existing spelling.

Tests: `python3 -m unittest discover -s greg-zone/shelver`. They use temporary
folders only. After a code change, rebuild and recreate only this service:
`docker compose build shelver && docker compose up -d --no-deps shelver`.
The import log is `imports.jsonl` on the `greg-zone_shelver-state` volume, also
served by `GET /history`.

#### Drop apps — one-file micro-apps (slack profile)

Anyone in Slack can ask Hermes to "drop an app" — she builds a single-file
HTML page (Tailwind via CDN) and publishes it with **anonymous** Cloudflare
Drop (`wrangler deploy --temporary`). Each deploy uses a throwaway Cloudflare
account that Cloudflare auto-deletes if unclaimed for ~60 minutes, so links
are ephemeral by design and **nothing ever touches Greg's Cloudflare account**
— do not "fix" expiring links by adding a `CLOUDFLARE_API_TOKEN`.

The moving parts, all under `profiles/hermes-slack/` on the hermes volume:

- `plugins/drop-app/` — the plugin: six typed tools (`drop_app_new/list/read/
  write/copy/deploy`) plus `template.html`. The Slack profile has no terminal,
  so this follows the sparkify pattern: the model supplies only slugs, app
  names, and HTML — never a shell command or wrangler flag.
- `drop-apps/<YYYY-MM-DD>-<slug>/index.html` — the apps. The local file is the
  durable artifact; the URL is a disposable view of it. Each dir also gets
  `claim-url.txt` after deploy — the claim URL grants ownership of the temp
  account, is for Greg only, and is deliberately scrubbed from everything the
  model sees. Never post it to Slack.
- `tools/wrangler/` — pinned wrangler (see `container-init/05-install-wrangler`
  for the version and upgrade procedure). `tools/wrangler-config/` is the
  wrangler `XDG_CONFIG_HOME`; its cached temp-account credentials are why
  redeploys within the hour keep the same URL.

Anonymous deployments sit behind Cloudflare's bot challenge for non-browser
clients — `curl` gets 403 + `cf-mitigated: challenge`, which means the app IS
live (browsers pass the challenge automatically). Don't debug that 403.

The workflow rules (context gathering, confirm-before-redeploy, no shared
state between viewers, proactive-offer limits) live in that profile's SOUL.md
under "Drop apps".

#### Nurse — Baby HQ helper (nurse profile)

Greg and Cynthia share one Discord channel, `#hermes-nurse`, with this
profile. It logs baby care, answers questions about the
[Baby HQ](https://app.notion.com/p/426b99230a5d819194e3ec9d45609e75) Notion
page, and chats about baby care. `group_sessions_per_user: false`, so both
parents share one conversation; Hermes prefixes each message with the
sender's Discord name (`greg` or `cynthia`).

The channel is a free-response channel (`DISCORD_FREE_RESPONSE_CHANNELS` in
the profile's `.env`), so Hermes answers every message there without an
@mention. Keep it that way: voice memos can't carry a mention, and Discord's
autocomplete often inserts the bot's *role* (`<@&…>`), which Hermes does not
count as mentioning the bot. Without it, the bot connects fine and silently
ignores everything.

`DISCORD_FREE_RESPONSE_AUTO_THREAD=true` makes each new message in the
channel open a thread, the same as an @mention does elsewhere. Threads are
also what makes the conversation shared: under the multiplexer the profile's
own `group_sessions_per_user: false` is not honoured (the channel session
key still carries the sender's ID), but threads are shared between
participants by default.

- **One tool, one boundary.** Every Notion read and write goes through
  `scripts/babyhq.py`. It knows only Baby HQ's seven tables and seven pages,
  rejects any value that isn't an allowed option, and has no delete command.
  The Notion key is the shared "Mac Mini Hermes" integration, which can see
  the rest of the workspace, so the Baby HQ boundary is enforced by the
  script and `SOUL.md`, not by Notion.
- **Follow-up questions come from the script.** A missing required field
  makes it print `MISSING` and exit 2 without writing; Hermes asks for that
  field. `--partial` writes anyway when nobody answers.
- **Skills are trimmed on purpose** to the single `baby-hq` skill. Web search,
  page fetching, image reading, image generation and voice transcription are
  built-in tools, not skills, so they still work. Don't restore the bundled
  skills.
- Baby HQ's own "For agents" toggle holds the same table contract for other
  agents (Claude). Change the two together.

#### Skills

Bundled skills the user has edited are pinned by md5 in
`skills/.bundled_manifest` and are **never** overwritten by a `docker pull` —
durable, but they also stop receiving upstream fixes. `google-workspace` is
pinned this way.

Google OAuth re-auth goes through that skill's `setup.py` (`--auth-url`, then
`--auth-code` with the **full** redirect URL) and nothing else. **Never use the
OOB flow** (`urn:ietf:wg:oauth:2.0:oob`) — Google removed it in January 2023,
and it cannot be revived by disabling PKCE or by hand-rolling the exchange with
curl. Several multi-hour debugging loops came from agents concluding `setup.py`
was broken and writing a replacement. It isn't. Read that skill's Re-Auth
Runbook first.

The Slack bot's personality, rules and capability list live in
`profiles/hermes-slack/SOUL.md`. If Hermes claims she can't do something she
demonstrably can, check there before touching config — she once insisted she
couldn't read links because SOUL.md named `browser_*` tools that profile has
never had.

### Log and Metric Retention

**Prometheus** keeps 200h of metrics (~1GB), enforced by Prometheus itself via
`--storage.tsdb.retention.time=200h` in its `command:` block.

Retention covers blocks only. The write-ahead log (WAL) is trimmed by each
two-hour compaction, and one corrupt WAL segment makes that trim fail every time
while Prometheus stays up and healthy. That grew `prometheus-data` to 26GB between
2026-11-04 and 2026-12-26. `PrometheusCompactionFailing` in
`prometheus/container_alerts.yml` now pages on it, and its description carries
the fix. An unclean stop is the likely cause, and `docker-reload.sh` stops Docker
with `pkill -9`.

**Loki** keeps 7 days of logs, enforced by the **compactor**, not by the
setting that looks like it does the enforcing. In `loki/loki.yml`,
`retention_period` only declares the policy; the `compactor:` block — with
`retention_enabled: true` plus `delete_request_store: filesystem`, both
required on Loki 3.x — is what actually deletes. Without it, Loki accepts the
config, logs a retention error every 15 minutes, and deletes nothing, while
the config looks correct and the volume grows unbounded.

Because a silently-stalled compactor is the failure mode, the config keeps
retention *observable*, not just enabled:

- Keep the `compactor:` block in `loki.yml` (`retention_period` alone is
  inert) and keep `delete_request_store: filesystem` in it.
- Keep the `loki` scrape job in `prometheus/prometheus.yml`. It exists to feed
  the alert below — Loki's own logs are not somewhere anyone looks.
- Keep `LokiRetentionStalled` in `prometheus/container_alerts.yml`,
  **including its `absent()` branch**. The bare `time() - metric > 3600` form
  has no series to evaluate if the metric disappears, so it would go silent in
  exactly the scenario it guards against — the compactor config being removed.
  (Verified both ways: naive expr goes silent, guarded expr fires.)
- `retention_delete_delay: 2h` means reclaimed disk lags marking by two hours.
  A successful retention run is not the same as bytes returned.

**When `LokiRetentionStalled` fires:** a single bad index entry aborts the
retention run for *every* table, so one corrupt entry stops all deletion.
Runbook (exercised successfully three times, most recently 2026-08-24):

1. `docker logs loki | grep "failed to apply retention"` — the error names the
   table (`index_NNNNN`) and chunk
   (`fake/<fp>:<from_hex>:<through_hex>:<checksum>`).
2. Confirm the data at stake is already expired: `from`/`through` are ms
   epochs, and table `index_NNNNN` covers the UTC day starting at
   `NNNNN × 86400`. Retention trips on chunks as they cross the boundary, so
   the affected table is normally the oldest one, at or past expiry.
3. The loki image has no shell; work on the volume through a helper:
   `docker run --rm -v greg-zone_loki-data:/loki busybox sh -c '...'`
4. Delete the bad table from **both** `/loki/chunks/index/index_NNNNN` and
   `/loki/boltdb-shipper-cache/index_NNNNN` (the cache may no longer hold the
   old table — only the missing pieces need deleting), and delete the
   offending chunk file under `/loki/chunks/` — its filename is the base64 of
   the full `fake/...` string from the error.
5. `docker restart loki`. The compactor waits ~10 minutes after boot, then
   runs every 15 minutes; confirm a pass with no `failed to apply retention`.

Deleting an index table forfeits queries against that one day of logs — data
the policy was about to delete anyway.

**Root cause (identified 2026-08-24): this is not corruption.** It is a known
upstream regression in Loki 3.6.0+ —
[grafana/loki#23358](https://github.com/grafana/loki/issues/23358), introduced
by PR #19093, fix pending in PR #23402. `RemoveChunk` recomputes a chunk's
index keys across *every* day-bucket the chunk overlaps, so a chunk spanning
UTC midnight yields a key for the previous day's table too; that key is
legitimately absent from the current table, and 3.6.0+ treats the absence as
fatal ("could not find entry of chunk ... to remove it"), aborting the whole
run. The compose file used `grafana/loki:latest`, so the stack silently
crossed onto the broken 3.6+ line on some past pull; every midnight-spanning
chunk reaching the retention edge then re-triggered it (days-to-weekly
cadence), and the runbook above clears each occurrence but cures nothing.

**Current state: image is TEMPORARILY pinned to `grafana/loki:3.5.12`** —
the last line that predates the regression, still patched upstream. As of
2026-08-24 no released version contains the fix (newest release 3.7.6 is
affected; fix PR #23402 unmerged). When a release newer than 3.7.6 ships with
#23402 merged, upgrade to it and clean up both this paragraph and the pin
comment in `greg-zone/docker-compose.yml`.

### Container Log Rotation

Every service in `docker-compose.yml` must carry a `logging:` block:

```yaml
    logging:
      options:
        max-size: '10m'
        max-file: '3'
```

There is no daemon-level default in `~/.docker/daemon.json`, so a service
without this writes an unrotated json log that grows until the disk does —
multi-gigabyte container logs are the observed result, not a hypothetical.
Every current service carries the block; when adding a new service, add it
before first `up`.

The block only takes effect on container **recreate**, not `restart`. Mind the
`network_mode: service:*` chains when recreating: `caddy-tailscale` and
`prowlarr` share the `tailscale` netns, and `transmission` shares
`tailscale-exit-node`'s. Recreate the provider first, then its dependents, or
the dependents come back without a network.

### Service Dependencies

- External drive: `/Volumes/T7/Vaults` (required for copyparty, kiwix, shelver) - T7 is now the main data hub
- Wokyis M.2 SSD: `/Volumes/Wokyis M.2 SSD - Storage/Vaults` (required for copyparty, freshrss, transmission, minecraft, hermes, shelver)
  - GregZone Vault: Contains freshrss, transmission, minecraft, hermes data
  - Hobby Vault: Contains llm models and music production files
- Environment variables (in `greg-zone/.env`):
  - `COPYPARTY_CLOUDFLARED_TOKEN` (required for copyparty)
  - `TAILSCALE_AUTH_KEY` (required for Tailscale)
  - `TAILSCALE_EXIT_NODE_AUTH_KEY` (required for the tailscale-exit-node container Transmission routes through)
  - `TAILSCALE_TYPERION_STAGING_AUTH_KEY` (required for the typerion-staging exit node)
  - `TYPERION_CLOUDFLARE_API_TOKEN` (required for typerion-staging-gate: Zone WAF Edit on typerion.dev and typerion.ai)
  - `TRANSMISSION_PASSWORD` (required for Transmission)
  - `GRAFANA_PASSWORD` (required for Grafana)
  - `HERMES_DASHBOARD_BASIC_AUTH_USERNAME` / `PASSWORD` / `SECRET` (required for Hermes dashboard)
  - `DISCORD_*_WEBHOOK_URL` (various Discord webhooks)
  - `ALERT_MONITOR_SECRET` (required for alert monitors)
  - `INFRA_REDIS_PASSWORD` (required for Redis)
  - `PLAYIT_SECRET_KEY` (required for Playit)
  - `WOODPECKER_GITHUB_CLIENT` / `WOODPECKER_GITHUB_SECRET` (classic GitHub OAuth app for Woodpecker CI login)
  - `WOODPECKER_AGENT_SECRET` (shared secret for Woodpecker agent<->server gRPC)

## CLI Tools Available

### Modern Replacements

- `rg` (ripgrep) - faster grep
- `bat` - syntax-highlighted cat
- `fd` - faster find
- `eza` - modern ls with icons
- `zoxide` - smart cd with frecency
- `fzf` - fuzzy finder
- `tealdeer` - tldr for quick help

### Development Tools

- `neovim` - primary editor
- `tmux` - terminal multiplexer
- `docker` + `lazydocker` - container management
- `gh` - GitHub CLI
- Language support: Node.js (fnm), Lua, Gleam, TypeScript

### Media & Utilities

- `ffmpeg` - video/audio processing
- `yt-dlp` - video downloading
- `shellcheck` - shell script linting

### Code Quality Tools

- `ruff` - Python linting and formatting
- `stylua` - Lua code formatting
- `shellcheck` - Shell script linting
- `prettier` - JavaScript/JSX code formatting

## Development Workflow

### Approach

- **Iterative changes:** Small, incremental improvements
- **Extensive testing:** All configurations are actively used (dogfooding)
- **Machine compatibility:** Configurations work across multiple macOS devices
- **Stow-based deployment:** Easy to set up on new machines

### Making Changes

1. Edit configurations in their respective stowable directories
2. Test changes (since this is your live environment)
3. Use `scripts/stow.sh` to apply changes if needed
4. Commit iteratively with descriptive messages

### Environment Variables

- `GREG_DOTFILES_PATH` - Path to this repository (used in aliases)

## Machine-Specific Considerations

### Universal Configs

Most configurations (nvim, tmux, zsh, git) work across all devices.

### Machine-Specific Configs

- **mini/**: Shared by both Mac Minis reached remotely (greg-zone and workhorse)
- **mini-greg-zone/**: greg-zone Mac Mini specific tools and configs
- **front/**: Work laptop specific configurations (private submodule)

### External Dependencies

- `/Volumes/T7/Vaults` - Main external drive for media and backups (data hub)
- Tailscale network for secure remote access
- Cloudflare tunnel for public copyparty access

### Mac Mini Power Management

The Mac Mini runs greg-zone 24/7, so it must never sleep. macOS defaults assume a
personal workstation and will sleep it on slight provocation. Current settings:

| Setting | Value | Why |
| --- | --- | --- |
| `pmset -c sleep` | `0` | Never idle-sleep on AC |
| `pmset -u sleep` | `0` | **Non-default.** Don't sleep just because the UPS took over |
| `pmset -u womp` | `1` | **Non-default.** Stay network-wakeable on UPS power |
| `pmset -u haltremain` | `5` | Clean shutdown when the UPS has 5 min runtime left |

`-c` is the AC profile, `-u` the UPS profile; macOS switches the instant the UPS
reports battery. The principle behind the two non-defaults: on UPS power the
Mini must either stay fully up or shut down cleanly — never sleep. A slept Mini
does not wake when AC returns, and without womp it can't even be woken over the
network, so sleep turns a momentary blip into an outage that lasts until
someone physically touches the machine. Shutdown, by contrast, self-recovers:
`haltremain` plus `autorestart 1` bring it back when power does. Keep
low-battery handling as a shutdown and never reintroduce sleep here.

**If greg-zone misbehaves across unrelated containers** — Sparkify
restart-storming, Grafana gaps, containers "up" but silent — check whether the
host slept before debugging any single service:

```sh
pmset -g log | grep -E "Entering Sleep state|DarkWake"
pmset -g ps   # power source + UPS charge
```

Prometheus, Alertmanager, and the alert monitors all run **on** the Mini, so a
sleeping host silences its own alerting — nothing pages you. The UPS reported
only ~6 min runtime at "100%" (aged battery), so ride-through is minimal.

### Self-Maintenance

This AGENTS.md should be kept up-to-date as the environment evolves. Feel free to update this file when:

- New tools or aliases are added
- Workflow preferences change
- New services or configurations are introduced
- Dependencies change
- Binary commands are added or modified

### Testing Expectations

- Test all changes locally before committing (dogfooding approach)
- For stow changes: verify symlinks work correctly with `stow -n` (dry run) first
- For scripts: test error conditions and edge cases
- For configs: ensure they don't break existing workflows

### Safety Considerations

- Most files in this repo are version controlled and safe to modify
- **Caution needed for non-committed config files** - check `.gitignore` files throughout the repo to identify which configs are local/personal and not version controlled
- These non-committed files often contain machine-specific paths, credentials, or personal preferences that should be backed up before modification
- When in doubt, check `git status` to see if a file is tracked before making changes

## Notes for AI Assistants

### Preferred Tools

- Use `bat` instead of `cat` for file reading
- Use `rg` instead of `grep` for searching
- Use `fd` instead of `find` for file discovery
- Use `eza` instead of `ls` for directory listing

### Available Scripts

All scripts in `scripts/` are well-documented with error handling. Not all carry the
executable bit — `stow.sh`, `stylua.sh`, and `zsh-startup-profile.sh` do not — so invoke
them as `sh scripts/<name>.sh` rather than `./scripts/<name>.sh`.

### Available Binaries

All commands in `~/.local/bin/` are available when stow is applied (see Binary Commands section above).

### Docker Services

All Docker services are managed via `greg-zone/docker-services.sh`, which provides a unified interface to docker-compose with additional error checking and convenience features.

**Minimal Impact Testing:**
When making changes or testing services, **always target specific services** rather than affecting the entire infrastructure:

- Use `docker-compose restart <service>` instead of `docker-compose restart` (all services)
- Use `docker-compose stop <service>` instead of `docker-compose down` (all services)
- Use `docker-compose up -d <service>` to start only specific services
- Example: Testing Minecraft changes should only affect `minecraft`, `minecraft-backup`, `minecraft-alert-monitor`, `playit`, and `mc-monitor` - copyparty, freshrss, and monitoring should continue running (these five are currently profile-gated — see Minecraft Profile above)
- Never run `COMPOSE_PROFILES=minecraft docker-compose down` — `down` ignores service arguments and would take the entire stack down

**Important: Rebuilding Images for Code Changes**
When making changes to Python files or other source code that Docker services depend on:

1. **Rebuild the image** to ensure changes are reflected: `cd greg-zone && docker-compose build <service>`
2. **Stop the service**: `cd greg-zone && docker-compose down <service>`
3. **Start the service again**: `cd greg-zone && docker-compose up -d <service>`

**Critical Workflow:** Code changes → Build → Down → Up

- **Code changes alone are NOT enough** - even restarting containers won't pick up new code
- **You MUST rebuild the image** after code changes before restarting containers
- This is especially critical for services in `greg-zone/` that build custom images from local Python files (e.g., alert monitors, webhook services)
- Without rebuilding, containers will continue running the old code even after file changes and container restarts

**Volume Mount Changes on macOS**
When adding new external volume mounts to Docker containers on macOS:

- **Use `cd greg-zone && docker-compose down <service> && docker-compose up -d <service>`** instead of just `restart`
- **Restart alone may not properly mount new external volumes**
- This is particularly important when adding new drives or changing volume paths in `greg-zone/docker-compose.yml`
- Always verify volume mounts with `docker exec <container> ls -la <mount-path>` after changes

# Completion for hermes-chat: its flags and the Hermes profile names.
# Written in syntax POSIX sh can parse, because scripts/shellcheck.sh lints
# every .sh file as sh. A .zsh file would load before compinit.

# Profiles live on the hermes volume, so Hermes's own completion, which looks
# in ~/.hermes/profiles, finds none on this machine.
_hermes_profiles_dir='/Volumes/Wokyis M.2 SSD - Storage/Vaults/GregZone Vault/hermes/profiles'

if [ -n "${ZSH_VERSION-}" ]; then
  _hermes_chat() {
    _arguments \
      '-p[Hermes profile]:profile:_hermes_chat_profiles' \
      '--profile[Hermes profile]:profile:_hermes_chat_profiles' \
      '--resume[resume a chat by ID or title, or pick one when no value is given]::session:' \
      '-r[resume a chat by ID or title, or pick one when no value is given]::session:' \
      '--continue[continue the most recent chat, or one by name]::name:' \
      '-c[continue the most recent chat, or one by name]::name:' \
      '--model[model for this chat]:model:' \
      '--yolo[skip approval prompts for dangerous commands]'
  }

  _hermes_chat_profiles() {
    # Profile names never contain spaces, so word splitting is safe here.
    # shellcheck disable=SC2046
    compadd -- default $(command ls "$_hermes_profiles_dir" 2>/dev/null)
  }

  compdef _hermes_chat hermes-chat
fi

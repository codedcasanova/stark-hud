# Stark HUD shell setup. Loaded from ~/.zshrc by the installer.
[[ -o interactive ]] || return

_hb="$(/opt/homebrew/bin/brew --prefix 2>/dev/null || /usr/local/bin/brew --prefix 2>/dev/null || echo /opt/homebrew)"

# History: big, shared between tabs, no repeats
HISTFILE="$HOME/.zsh_history"
HISTSIZE=50000
SAVEHIST=50000
setopt SHARE_HISTORY HIST_IGNORE_ALL_DUPS HIST_IGNORE_SPACE HIST_REDUCE_BLANKS
setopt AUTO_CD INTERACTIVE_COMMENTS

# Tab completion: a menu you can arrow through, ignores upper/lower case
fpath=("$_hb/share/zsh/site-functions" $fpath)
autoload -Uz compinit && compinit
zstyle ':completion:*' menu select
zstyle ':completion:*' matcher-list 'm:{a-z}={A-Za-z}'

# Up/Down arrows search history for what you already typed
autoload -Uz up-line-or-beginning-search down-line-or-beginning-search
zle -N up-line-or-beginning-search
zle -N down-line-or-beginning-search
bindkey '^[[A' up-line-or-beginning-search
bindkey '^[[B' down-line-or-beginning-search

export BAT_THEME="ansi"
export FZF_DEFAULT_OPTS="--height=45% --layout=reverse --border=rounded \
--color=bg+:#0B3A4F,fg:#CFEFFF,fg+:#E8FBFF,hl:#00E5FF,hl+:#80F2FF,border:#18708C,prompt:#FFC845,pointer:#FF3B3B,info:#FFC845"

# Shortcuts for you only (skipped inside Claude Code so its own commands behave normally)
if [[ -z "$CLAUDECODE" ]]; then
  command -v eza >/dev/null && {
    alias ls='eza --icons --group-directories-first'
    alias ll='eza -lah --icons --group-directories-first --git'
    alias tree='eza --tree --icons --level=2 --git-ignore'
  }
  command -v bat >/dev/null && alias cat='bat --paging=never --style=plain'
  alias cc='claude'
  alias ccr='claude --resume'
  alias gs='git status -sb'
  alias gl='git log --oneline --graph --decorate -20'
  alias ..='cd ..'
  alias ...='cd ../..'

  command -v fzf >/dev/null && source <(fzf --zsh)              # Ctrl+R history search, Ctrl+T file search
  command -v zoxide >/dev/null && eval "$(zoxide init zsh)"     # z <part of a folder name> jumps there
  command -v starship >/dev/null && eval "$(starship init zsh)" # the prompt

  [[ -r "$_hb/share/zsh-autosuggestions/zsh-autosuggestions.zsh" ]] && {
    source "$_hb/share/zsh-autosuggestions/zsh-autosuggestions.zsh"
    ZSH_AUTOSUGGEST_HIGHLIGHT_STYLE='fg=#3A5A70'
  }
  [[ -r "$_hb/share/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh" ]] &&
    source "$_hb/share/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh"  # keep last
fi
unset _hb

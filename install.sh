#!/usr/bin/env bash
# Stark HUD installer: a Tony Stark style makeover for iTerm2 and Claude Code on macOS.
# Everything it changes is backed up first to ~/.stark-hud-backup-<date>. Undo with ./uninstall.sh.
#
# Options (environment variables):
#   SKIP_BREW=1           don't install anything with Homebrew
#   SKIP_ITERM_DEFAULT=1  add the iTerm profiles but don't make Stark HUD the default
#   SKIP_GIT=1            don't change git's diff colors
set -euo pipefail

REPO="$(cd "$(dirname "$0")" && pwd)"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$HOME/.stark-hud-backup-$STAMP"
n=1
while [ -e "$BACKUP" ]; do BACKUP="$HOME/.stark-hud-backup-$STAMP-$n"; n=$((n + 1)); done
CLAUDE_DIR="$HOME/.claude"
ITERM_DIR="$HOME/Library/Application Support/iTerm2/DynamicProfiles"
STARK_GUID="5D4E7C1A-9B3F-4A2E-8C6D-A11CE0FFEE01"

say() { printf '\033[38;2;0;229;255m◉\033[0m %s\n' "$*"; }
warn() { printf '\033[38;2;255;200;69m▲\033[0m %s\n' "$*"; }

[ "$(uname)" = "Darwin" ] || { echo "Stark HUD is for macOS."; exit 1; }

# ---------- 1. tools ----------
BREW=""
for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && BREW="$b" && break; done
if [ "${SKIP_BREW:-0}" != "1" ]; then
  if [ -z "$BREW" ]; then
    warn "Homebrew isn't installed. Get it from https://brew.sh, then run ./install.sh again."
    exit 1
  fi
  say "Installing tools and the JetBrains Mono Nerd Font with Homebrew…"
  HOMEBREW_NO_AUTO_UPDATE=1 "$BREW" install node starship eza bat fzf zoxide git-delta \
    zsh-autosuggestions zsh-syntax-highlighting font-jetbrains-mono-nerd-font
fi
[ -n "$BREW" ] && eval "$("$BREW" shellenv)"
NODE="$(command -v node || true)"
[ -n "$NODE" ] || { warn "Node.js is needed for the dashboard. Install it (brew install node) and run again."; exit 1; }

# ---------- 2. backup ----------
say "Backing up your current settings to $BACKUP"
mkdir -p "$BACKUP"
chmod 700 "$BACKUP"
for f in .zshrc .claude/settings.json .config/starship.toml .gitconfig; do
  if [ -f "$HOME/$f" ]; then mkdir -p "$BACKUP/$(dirname "$f")"; cp -p "$HOME/$f" "$BACKUP/$f"; fi
done
defaults export com.googlecode.iterm2 "$BACKUP/iterm2.plist" 2>/dev/null || true

# ---------- 3. Claude Code: dashboard, theme, tips, greeting ----------
say "Installing the Claude Code dashboard and JARVIS theme…"
mkdir -p "$CLAUDE_DIR/hud" "$CLAUDE_DIR/themes"
cp "$REPO"/claude/hud/* "$CLAUDE_DIR/hud/"
cp "$REPO"/claude/themes/*.json "$CLAUDE_DIR/themes/"
chmod +x "$CLAUDE_DIR/hud/boot.sh"

"$NODE" - "$CLAUDE_DIR/settings.json" "$NODE" <<'JS'
const fs = require('fs');
const [file, node] = process.argv.slice(2);
let s = {};
if (fs.existsSync(file)) {
  try { s = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { console.error('Your ~/.claude/settings.json is not valid JSON; fix it and run again.'); process.exit(1); }
}
s.theme = 'custom:stark-hud';
s.statusLine = { type: 'command', command: node + ' ~/.claude/hud/stark-hud.mjs', padding: 0, refreshInterval: 1 };
s.spinnerVerbs = { mode: 'replace', verbs: [
  'Spinning up the arc reactor', 'Calibrating repulsors', 'Running diagnostics', 'Rerouting power',
  'Compiling nanites', 'Consulting J.A.R.V.I.S.', 'Scanning the perimeter', 'Charging the unibeam',
  'Fabricating a new suit', 'Engaging thrusters', 'Cross-referencing databases', 'Overclocking the workshop',
  'Deploying the Iron Legion', 'Synthesizing a new element', 'Locking targets'] };
s.spinnerTipsOverride = { tipsFile: '~/.claude/hud/tips.json', label: 'JARVIS' };
s.hooks = s.hooks || {};
const ss = (s.hooks.SessionStart = s.hooks.SessionStart || []);
const has = ss.some((e) => (e.hooks || []).some((h) => String(h.command || '').includes('hud/boot.sh')));
if (!has) ss.push({ matcher: 'startup', hooks: [{ type: 'command', command: '~/.claude/hud/boot.sh', timeout: 5 }] });
fs.mkdirSync(require('path').dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
JS

# ---------- 4. shell: prompt, suggestions, shortcuts ----------
say "Setting up your shell…"
mkdir -p "$HOME/.config/stark-hud"
cp "$REPO/shell/zshrc.zsh" "$HOME/.config/stark-hud/zshrc.zsh"
MARK="# >>> stark-hud >>>"
if ! grep -qF "$MARK" "$HOME/.zshrc" 2>/dev/null; then
  printf '\n%s\n[ -r "$HOME/.config/stark-hud/zshrc.zsh" ] && source "$HOME/.config/stark-hud/zshrc.zsh"\n# <<< stark-hud <<<\n' "$MARK" >> "$HOME/.zshrc"
fi
if [ ! -f "$HOME/.config/starship.toml" ] && command -v starship >/dev/null; then
  starship preset tokyo-night -o "$HOME/.config/starship.toml"
fi

# ---------- 5. git: colorful code changes ----------
if [ "${SKIP_GIT:-0}" != "1" ] && command -v delta >/dev/null && [ -z "$(git config --global core.pager || true)" ]; then
  git config --global core.pager delta
  git config --global interactive.diffFilter 'delta --color-only'
  git config --global delta.navigate true
  git config --global delta.line-numbers true
  git config --global delta.syntax-theme ansi
fi

# ---------- 6. iTerm2 ----------
say "Adding the Stark HUD and Tokyo Night window styles to iTerm2…"
mkdir -p "$ITERM_DIR"
for f in "$REPO"/iterm/*.json; do
  sed "s#__HOME__#$HOME#g" "$f" > "$ITERM_DIR/$(basename "$f")"
done
if [ "${SKIP_ITERM_DEFAULT:-0}" != "1" ]; then
  defaults write com.googlecode.iterm2 "Default Bookmark Guid" -string "$STARK_GUID"
  defaults write com.googlecode.iterm2 TabStyleWithAutomaticOption -int 5
  defaults write com.googlecode.iterm2 TerminalMargin -int 16
  defaults write com.googlecode.iterm2 TerminalVMargin -int 12
  defaults write com.googlecode.iterm2 HideScrollbar -bool true
fi

echo
say "Done. Quit iTerm2 (⌘Q), open it again, then type: cc"
say "Your old settings are in $BACKUP (undo anytime with ./uninstall.sh)"

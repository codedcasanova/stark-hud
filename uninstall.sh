#!/usr/bin/env bash
# Stark HUD uninstaller: puts back the settings saved by install.sh and removes Stark HUD files.
# Tools installed with Homebrew are left in place (remove them with `brew uninstall` if you like).
set -euo pipefail

BACKUP="$(ls -d "$HOME"/.stark-hud-backup-* 2>/dev/null | sort | head -1 || true)"
say() { printf '\033[38;2;0;229;255m◉\033[0m %s\n' "$*"; }

if [ -n "$BACKUP" ]; then
  say "Restoring settings from $BACKUP (the first backup, from before Stark HUD)"
  for f in .zshrc .claude/settings.json .config/starship.toml .gitconfig; do
    [ -f "$BACKUP/$f" ] && cp -p "$BACKUP/$f" "$HOME/$f"
  done
  [ -f "$BACKUP/iterm2.plist" ] && defaults import com.googlecode.iterm2 "$BACKUP/iterm2.plist"
else
  say "No backup found; removing the Stark HUD line from ~/.zshrc only."
  [ -f "$HOME/.zshrc" ] && sed -i '' '/# >>> stark-hud >>>/,/# <<< stark-hud <<</d' "$HOME/.zshrc"
fi

rm -f "$HOME/Library/Application Support/iTerm2/DynamicProfiles/stark-hud.json" \
      "$HOME/Library/Application Support/iTerm2/DynamicProfiles/tokyo-night.json" \
      "$HOME/.claude/themes/stark-hud.json" "$HOME/.claude/themes/tokyo-night.json" \
      "$HOME/.config/stark-hud/zshrc.zsh"
rm -rf "$HOME/.claude/hud"
say "Removed. Quit iTerm2 (⌘Q) and open it again."

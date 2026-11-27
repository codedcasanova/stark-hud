#!/bin/bash
# Stark HUD boot: a quiet start-up chime and greeting when Claude Code opens in iTerm.
# Silent everywhere else (for example the Claude desktop app).
cat >/dev/null
[ "$TERM_PROGRAM" = "iTerm.app" ] || exit 0
( /usr/bin/afplay -v 0.25 /System/Library/Sounds/Hero.aiff >/dev/null 2>&1 & )
h=$(/bin/date +%H)
if [ "$h" -lt 5 ] || [ "$h" -ge 22 ]; then g="Late shift"
elif [ "$h" -lt 12 ]; then g="Good morning"
elif [ "$h" -lt 17 ]; then g="Good afternoon"
else g="Good evening"; fi
printf '{"systemMessage":"◉ J.A.R.V.I.S. online. %s. All systems nominal."}\n' "$g"

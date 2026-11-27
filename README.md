# Stark HUD

A Tony Stark style makeover for **Claude Code** and **iTerm2** on macOS: a live JARVIS dashboard under your prompt, an arc-reactor color theme and a HUD terminal background.

![Claude Code at work in iTerm2 with the Stark HUD dashboard](docs/screenshot-working.png)

## What you get

![Anatomy of the J.A.R.V.I.S. dashboard](docs/hud-anatomy.png)

**A live dashboard in Claude Code** (refreshes every second):

| Line | What it shows |
|---|---|
| Header | Spinning arc reactor, the model, effort and thinking mode, a greeting and a clock |
| **MEMORY CORE** | How full Claude's context window is: a cyan → gold → red gauge, token count and a trend line. Past 80% it tells you to `/compact` |
| **5H POWER** | Your 5-hour usage limit, when it refills, and a forecast: `✓ on pace` or `▲ runs out in 28m`. Your 7-day limit is on the right |
| Telemetry | Estimated cost and cost per hour, session length, share of time spent thinking, lines added and removed, and a **prompt-cache countdown** (replying before it expires is faster and uses less of your limit) |
| Footer | Git branch, ahead/behind and changed files, folder, pull request, and a **THREAT LEVEL**: `● NOMINAL`, `◆ ELEVATED` or a flashing `▲ CRITICAL` |

It shrinks to two lines in narrow windows. As memory or usage runs high, the gauges and the threat level shift from cyan to gold to red:

![Dashboard states: nominal, running hot and compact](docs/preview.png)

**Also in Claude Code**
- *Stark HUD* color theme: arc-reactor cyan, gold prompts, hot-rod red for shell commands
- Loading words like "Calibrating repulsors" and "Deploying the Iron Legion"
- JARVIS tips that explain the dashboard while you wait
- A quiet start-up chime and "J.A.R.V.I.S. online" greeting (only in iTerm2)

**iTerm2**
- *Stark HUD* profile: near-black navy, arc-reactor cyan cursor and a faint grid background with a glowing reactor
- *Tokyo Night* profile as a calmer alternative
- JetBrains Mono Nerd Font

**Shell (zsh)**
- [Starship](https://starship.rs) prompt with folder, Git branch and time
- Suggestions from your history as you type (press → to accept), syntax highlighting
- `Ctrl+R` history search and `Ctrl+T` file search ([fzf](https://github.com/junegunn/fzf)), `z <folder>` to jump ([zoxide](https://github.com/ajeetdsouza/zoxide))
- `ll` and `tree` with icons ([eza](https://github.com/eza-community/eza)), colorful `cat` ([bat](https://github.com/sharkdp/bat)), colorful Git diffs ([delta](https://github.com/dandavison/delta))
- Shortcuts: `cc` = `claude`, `ccr` = `claude --resume`, `gs` = git status, `gl` = git log

## In action

Real screenshots of Claude Code in iTerm2 with Stark HUD installed:

![Claude explaining the dashboard's forecast code](docs/screenshot-answer.png)

![Claude giving a tour of this repo](docs/screenshot-tour.png)

## Install

You need macOS, [Homebrew](https://brew.sh), [iTerm2](https://iterm2.com) and [Claude Code](https://code.claude.com).

```bash
git clone https://github.com/codedcasanova/stark-hud.git
cd stark-hud
./install.sh
```

Then quit iTerm2 (⌘Q), open it again and type `cc`.

The installer backs up everything it changes to `~/.stark-hud-backup-<date>` first. It adds to your Claude Code settings and keeps your existing hooks and permissions.

Options: `SKIP_BREW=1 ./install.sh` installs nothing with Homebrew, `SKIP_ITERM_DEFAULT=1` doesn't make Stark HUD the default iTerm2 profile, and `SKIP_GIT=1` leaves Git's diff colors alone.

## Customize

- **Slower refresh** (less battery): in `~/.claude/settings.json`, change `"refreshInterval": 1` to `2` or more.
- **Different dashboard width:** set `HUD_WIDTH` in front of the status line command, for example `HUD_WIDTH=100 node ~/.claude/hud/stark-hud.mjs`.
- **Tips and loading words:** edit `~/.claude/hud/tips.json` and `spinnerVerbs` in `~/.claude/settings.json`.
- **Background:** edit `claude/hud/make-wallpaper.mjs` and run `node make-wallpaper.mjs out.png`.
- **Calmer look:** pick *Tokyo Night* in iTerm2 → Settings → Profiles, and `/theme` in Claude Code.

## Uninstall

```bash
./uninstall.sh
```

This puts back the settings from your first backup and removes the Stark HUD files. Homebrew tools stay installed.

## Notes

- The cost figure is Claude Code's own estimate. On a subscription plan you aren't billed per request.
- Usage limits only show for Claude subscription accounts, after your first message.
- A fan-made project, not affiliated with or endorsed by Marvel or Anthropic.

## License

MIT

// Stark HUD: a Tony Stark style dashboard for the Claude Code status line.
// Claude Code sends session data as JSON on stdin; this prints a framed, colored HUD.
// Try it: echo '{}' | node ~/.claude/hud/stark-hud.mjs   (HUD_WIDTH=110 forces a width)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ESC = String.fromCharCode(27);
const NL = String.fromCharCode(10);
const RST = ESC + '[0m';
const BOLD = ESC + '[1m';
const ANSI = new RegExp(ESC + '[[][0-9;]*m', 'g');
const SPLIT = new RegExp('(' + ESC + '[[][0-9;]*m)');

const HOME = os.homedir();
const STATE_DIR = path.join(HOME, '.claude', 'hud', 'state');
const now = Number(process.env.HUD_NOW) || Date.now();
const sec = Math.floor(now / 1000);

let d = {};
try { d = JSON.parse(fs.readFileSync(0, 'utf8') || '{}') || {}; } catch { d = {}; }

// ---------- palette ----------
const C = {
  arc: [0, 229, 255], ice: [160, 246, 255], gold: [255, 200, 69], red: [255, 59, 59],
  green: [61, 255, 176], violet: [199, 125, 255], blue: [46, 155, 255],
  white: [226, 246, 255], dim: [96, 128, 146], steel: [30, 58, 76], frame: [24, 140, 176],
};
const fg = (c) => ESC + '[38;2;' + c[0] + ';' + c[1] + ';' + c[2] + 'm';
const p = (c, s, bold = false) => (bold ? BOLD : '') + fg(c) + s + RST;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * clamp(t, 0, 1)));
const ramp = (t) => (t < 0.55 ? mix(C.arc, C.gold, t / 0.55) : mix(C.gold, C.red, (t - 0.55) / 0.45));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const vis = (s) => [...s.replace(ANSI, '')].length;

function fit(s, n) {
  if (vis(s) <= n) return s;
  let out = '';
  let count = 0;
  for (const t of s.split(SPLIT)) {
    if (!t) continue;
    if (t[0] === ESC) { out += t; continue; }
    for (const ch of t) {
      if (count >= n - 1) return out + '…' + RST;
      out += ch;
      count++;
    }
  }
  return out + RST;
}

// ---------- formatting ----------
function fmtTok(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) { const k = (n / 1e3).toFixed(1); return (k.endsWith('.0') ? k.slice(0, -2) : k) + 'k'; }
  return String(Math.round(n));
}
function fmtDur(ms) {
  if (ms == null || !Number.isFinite(ms)) return '--';
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h' + String(m % 60).padStart(2, '0') + 'm';
  return Math.floor(h / 24) + 'd' + String(h % 24).padStart(2, '0') + 'h';
}
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const two = (n) => String(n).padStart(2, '0');

// ---------- terminal width ----------
function columns() {
  for (const v of [process.env.HUD_WIDTH, process.env.COLUMNS]) {
    const n = parseInt(v, 10);
    if (n > 20) return n;
  }
  try {
    const fd = fs.openSync('/dev/tty', 'r');
    const out = execFileSync('/bin/stty', ['size'], { stdio: [fd, 'pipe', 'ignore'], timeout: 300 }).toString().trim().split(' ')[1];
    const n = parseInt(out, 10);
    if (n > 20) return n;
  } catch { /* no terminal attached */ }
  return 0;
}

// ---------- data ----------
const model = d.model?.display_name || 'Claude';
const dir = d.workspace?.current_dir || d.cwd || '';
const cw = d.context_window || {};
const ctx = clamp(num(cw.used_percentage) ?? 0, 0, 100);
const ctxTok = num(cw.total_input_tokens);
const ctxMax = num(cw.context_window_size);
const rl = d.rate_limits || {};
const five = num(rl.five_hour?.used_percentage);
const fiveReset = num(rl.five_hour?.resets_at);
const week = num(rl.seven_day?.used_percentage);
const weekReset = num(rl.seven_day?.resets_at);
const cost = d.cost || {};
const spend = num(cost.total_cost_usd);
const dur = num(cost.total_duration_ms);
const apiMs = num(cost.total_api_duration_ms);
const added = num(cost.total_lines_added) ?? 0;
const removed = num(cost.total_lines_removed) ?? 0;
const pc = d.prompt_cache || null;

// ---------- per-session history (for trend lines and forecasts) ----------
function prune() {
  try {
    for (const f of fs.readdirSync(STATE_DIR)) {
      const full = path.join(STATE_DIR, f);
      if (Date.now() - fs.statSync(full).mtimeMs > 3 * 864e5) fs.unlinkSync(full);
    }
  } catch { /* ignore */ }
}
function history() {
  const id = String(d.session_id || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!id) return [[now, ctx, five, spend, fiveReset]];
  const file = path.join(STATE_DIR, id + '.json');
  let pts = [];
  try { pts = JSON.parse(fs.readFileSync(file, 'utf8')); if (!Array.isArray(pts)) pts = []; } catch { pts = []; }
  const last = pts[pts.length - 1];
  // Each point: [time, context %, 5-hour %, spend, 5-hour refill time]
  const pt = [now, Math.round(ctx * 10) / 10, five, spend, fiveReset];
  if (!last || now - last[0] >= 20000 || Math.abs(last[1] - pt[1]) >= 1 || last[2] !== five || last[4] !== fiveReset) {
    pts.push(pt);
    pts = pts.slice(-90);
    try {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      const tmp = file + '.' + process.pid;
      fs.writeFileSync(tmp, JSON.stringify(pts));
      fs.renameSync(tmp, file);
    } catch { /* ignore */ }
    if (Math.random() < 0.02) prune();
  }
  return pts;
}
function forecast(pts) {
  if (five == null || fiveReset == null) return null;
  // Only use readings from the current 5-hour window (same refill time, give or take
  // a minute), so the usage from before a refill doesn't distort the forecast.
  let recent = pts.filter((x) => x[2] != null && now - x[0] <= 45 * 60000 && x[4] != null && Math.abs(x[4] - fiveReset) <= 60);
  // A drop in usage also means the window refilled: keep only what came after it.
  for (let i = recent.length - 1; i > 0; i--) {
    if (recent[i][2] < recent[i - 1][2]) { recent = recent.slice(i); break; }
  }
  if (recent.length < 2) return { kind: 'cal' };
  const a = recent[0];
  const b = recent[recent.length - 1];
  const dt = b[0] - a[0];
  const dp = b[2] - a[2];
  if (dt < 3 * 60000) return { kind: 'cal' };
  if (dp <= 0) return { kind: 'ok' };
  const eta = (100 - five) / (dp / dt);
  return eta < fiveReset * 1000 - now ? { kind: 'hit', eta } : { kind: 'ok' };
}

// ---------- git (cached for 4 seconds) ----------
function git() {
  if (!dir) return null;
  const key = createHash('sha1').update(dir).digest('hex').slice(0, 12);
  const cache = path.join(os.tmpdir(), 'stark-hud-git-' + key + '.json');
  try {
    if (Date.now() - fs.statSync(cache).mtimeMs < 4000) return JSON.parse(fs.readFileSync(cache, 'utf8'));
  } catch { /* no cache yet */ }
  let g = null;
  try {
    const out = execFileSync('git', ['--no-optional-locks', '-C', dir, 'status', '--porcelain=v2', '--branch'], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 1000 }).toString();
    g = { branch: '', ahead: 0, behind: 0, staged: 0, modified: 0, untracked: 0, conflicts: 0 };
    for (const line of out.split(NL)) {
      if (line.startsWith('# branch.head ')) g.branch = line.slice(14);
      else if (line.startsWith('# branch.ab ')) {
        const [a, b] = line.slice(12).split(' ');
        g.ahead = Math.abs(parseInt(a, 10)) || 0;
        g.behind = Math.abs(parseInt(b, 10)) || 0;
      } else if (line[0] === '1' || line[0] === '2') {
        if (line[2] !== '.') g.staged++;
        if (line[3] !== '.') g.modified++;
      } else if (line[0] === 'u') g.conflicts++;
      else if (line[0] === '?') g.untracked++;
    }
  } catch { g = null; }
  try { fs.writeFileSync(cache, JSON.stringify(g)); } catch { /* ignore */ }
  return g;
}

// ---------- drawing pieces ----------
function bar(pct, w) {
  const v = clamp(pct ?? 0, 0, 100);
  const exact = (v / 100) * w;
  const full = Math.floor(exact);
  const rem = exact - full;
  // Thin line pieces (not full blocks) so gauges on neighbouring lines never touch.
  let s = '';
  for (let i = 0; i < w; i++) {
    const col = ramp(w > 1 ? i / (w - 1) : 0);
    if (i < full || (i === full && rem >= 0.75)) s += fg(col) + '━';
    else if (i === full && rem >= 0.25) s += fg(col) + '╸';
    else s += fg(C.steel) + '─';
  }
  return p(C.dim, '[') + s + RST + p(C.dim, ']');
}
function spark(values, n) {
  const blocks = '▁▂▃▄▅▆▇█';
  const vals = values.slice(-n);
  let s = p(C.steel, '·'.repeat(Math.max(0, n - vals.length)));
  for (const v of vals) s += fg(ramp(v / 100)) + blocks[clamp(Math.floor((v / 100) * 8), 0, 7)];
  return s + RST;
}
const pct = (v) => p(ramp(clamp(v, 0, 100) / 100), (Math.round(v) + '%').padStart(4), true);
const label = (icon, text, c) => p(c, icon, true) + ' ' + p(C.white, text.padEnd(11), true);
const SEP = p(C.steel, '  │  ');

function shortPath(full) {
  let s = full.startsWith(HOME) ? '~' + full.slice(HOME.length) : full;
  if (s.length > 34) s = '…/' + s.split('/').slice(-2).join('/');
  return s;
}

function render() {
  const cols = columns();
  const W = cols ? clamp(cols - 6, 30, 150) : 108;
  const IW = W - 4;
  const frame = (ch) => p(C.frame, ch);
  const row = (left, right = '') => {
    let l = left;
    if (vis(l) + vis(right) + 1 > IW) l = fit(l, Math.max(0, IW - vis(right) - 1));
    const gap = Math.max(right ? 1 : 0, IW - vis(l) - vis(right));
    return frame('│') + ' ' + l + ' '.repeat(gap) + right + ' ' + frame('│');
  };
  const edge = (lc, left, right, rc) => {
    let l = left;
    if (vis(l) + vis(right) + 3 > W) l = fit(l, Math.max(0, W - vis(right) - 3));
    const fill = Math.max(1, W - 2 - vis(l) - vis(right));
    return frame(lc) + l + p(C.steel, '━'.repeat(fill)) + right + frame(rc);
  };

  const pts = history();
  const fc = forecast(pts);
  const g = git();
  const pulse = mix(C.arc, C.ice, (Math.sin(now / 650) + 1) / 2);
  const reactor = p(pulse, '◐◓◑◒'[sec % 4], true);

  // threat level
  let threat = 0;
  if (ctx >= 60 || (five ?? 0) >= 70 || (week ?? 0) >= 80 || fc?.kind === 'hit') threat = 1;
  if (ctx >= 85 || (five ?? 0) >= 90 || (week ?? 0) >= 95) threat = 2;
  const threatText = threat === 2
    ? p(sec % 2 ? C.red : mix(C.red, C.steel, 0.5), '▲ CRITICAL', true)
    : threat === 1 ? p(C.gold, '◆ ELEVATED', true) : p(C.green, '● NOMINAL', true);

  // header tags
  const tags = [];
  if (d.effort?.level) tags.push(p(C.dim, 'effort ') + p(C.gold, String(d.effort.level)));
  if (d.thinking?.enabled) tags.push(p(C.violet, '✧ thinking'));
  if (d.fast_mode) tags.push(p(C.red, '≫ fast', true));
  if (d.agent?.name) tags.push(p(C.blue, '◈ ' + d.agent.name));
  if (d.worktree?.name) tags.push(p(C.blue, '⌥ ' + d.worktree.name));
  if (d.vim?.mode) tags.push(p(C.gold, d.vim.mode));
  if (d.output_style?.name && d.output_style.name !== 'default') tags.push(p(C.violet, d.output_style.name));

  const t = new Date(now);
  const hr = t.getHours();
  const greet = hr < 5 ? 'LATE SHIFT' : hr < 12 ? 'GOOD MORNING' : hr < 17 ? 'GOOD AFTERNOON' : hr < 22 ? 'GOOD EVENING' : 'LATE SHIFT';
  const clock = two(hr) + ':' + two(t.getMinutes()) + ':' + two(t.getSeconds());

  // compact layout for narrow windows
  if (W < 76) {
    const l1 = reactor + ' ' + p(C.ice, model.toUpperCase(), true) + ' ' + bar(ctx, 10) + pct(ctx)
      + (five != null ? p(C.steel, ' │ ') + p(C.dim, '5H') + pct(five) : '')
      + (spend != null ? p(C.steel, ' │ ') + p(C.gold, '$' + spend.toFixed(2)) : '');
    const l2 = (g?.branch ? p(C.arc, '⎇ ') + p(C.ice, g.branch) + (g.modified + g.staged ? p(C.gold, ' ●' + (g.modified + g.staged)) : '') + '  ' : '')
      + p(C.dim, shortPath(dir)) + '  ' + threatText;
    return [fit(l1, W), fit(l2, W)];
  }

  const BW = W >= 110 ? 26 : W >= 92 ? 18 : 12;
  const lines = [];

  // 1. header
  lines.push(edge('╭',
    frame('━◢ ') + reactor + ' ' + p(C.white, 'J.A.R.V.I.S', true) + frame(' ◣━ ') + p(C.ice, model.toUpperCase(), true)
      + (tags.length ? p(C.steel, ' · ') + tags.join(p(C.steel, ' · ')) : '') + ' ',
    ' ' + p(C.dim, greet) + ' ' + p(C.ice, clock, true) + ' ' + frame('━'),
    '╮'));

  // 2. memory core (context window)
  {
    const left = label('◉', 'MEMORY CORE', C.arc) + ' ' + bar(ctx, BW) + ' ' + pct(ctx)
      + (ctxTok != null && ctxMax ? '  ' + p(C.ice, fmtTok(ctxTok)) + p(C.dim, ' / ' + fmtTok(ctxMax)) : '');
    const advice = ctx >= 80 ? p(C.red, '▲ type /compact', true) + '  ' : '';
    lines.push(row(left, advice + p(C.dim, 'trend ') + spark(pts.map((x) => x[1]), 14)));
  }

  // 3. power (usage limits)
  if (five != null || week != null) {
    let left = label('⏻', '5H POWER', C.gold);
    if (five != null) {
      left += ' ' + bar(five, BW) + ' ' + pct(five) + '  ' + p(C.dim, '⟳ ') + p(C.ice, fmtDur(fiveReset != null ? fiveReset * 1000 - now : null));
      if (fc?.kind === 'hit') left += '  ' + p(C.red, '▲ runs out in ' + fmtDur(fc.eta), true);
      else if (fc?.kind === 'ok') left += '  ' + p(C.green, '✓ on pace');
      else if (fc?.kind === 'cal') left += '  ' + p(C.dim, '◇ calibrating');
    } else left += ' ' + p(C.dim, 'not reported');
    const right = week != null
      ? p(C.white, '7D ', true) + bar(week, 8) + ' ' + pct(week) + ' ' + p(C.dim, '⟳ ') + p(C.ice, fmtDur(weekReset != null ? weekReset * 1000 - now : null))
      : '';
    lines.push(row(left, right));
  } else {
    lines.push(row(label('⏻', 'POWER GRID', C.gold) + ' ' + p(C.dim, 'usage limits not reported yet')));
  }

  // 4. telemetry
  {
    const seg = [];
    if (spend != null) {
      let s = p(C.gold, '⌁ ', true) + p(C.gold, '$' + spend.toFixed(2), true) + p(C.dim, ' est');
      if (dur != null && dur >= 120000 && spend > 0) s += p(C.dim, ' · ') + p(C.gold, '$' + (spend / (dur / 3.6e6)).toFixed(2) + '/h');
      seg.push(s);
    }
    if (dur != null) {
      let s = p(C.arc, '◷ ', true) + p(C.ice, fmtDur(dur));
      if (apiMs != null && dur > 0) s += p(C.dim, ' · thinking ') + p(ramp(clamp(apiMs / dur, 0, 1)), Math.round(clamp(apiMs / dur, 0, 1) * 100) + '%');
      seg.push(s);
    }
    seg.push(p(C.white, '✎ ', true) + p(C.green, '+' + added) + ' ' + p(C.red, '−' + removed));
    if (pc) {
      if (pc.warm && num(pc.expires_at) != null) {
        const left = pc.expires_at * 1000 - now;
        const col = left < 20000 ? C.red : left < 60000 ? C.gold : C.ice;
        const hit = num(pc.hit_ratio);
        seg.push(p(C.arc, '◆ CACHE', true) + (hit != null ? ' ' + p(C.green, Math.round(hit * 100) + '%') : '') + ' ' + p(col, '⧗ ' + mmss(left), true));
      } else if (num(pc.requests) > 0) seg.push(p(C.dim, '◇ CACHE cold'));
    }
    lines.push(row(seg.join(SEP)));
  }

  // 5. footer
  {
    let left = frame('━ ');
    if (g?.branch) {
      left += p(C.arc, '⎇ ', true) + p(C.ice, g.branch, true);
      if (g.ahead) left += p(C.green, ' ↑' + g.ahead);
      if (g.behind) left += p(C.gold, ' ↓' + g.behind);
      if (g.staged) left += p(C.green, ' ✚' + g.staged);
      if (g.modified) left += p(C.gold, ' ●' + g.modified);
      if (g.untracked) left += p(C.dim, ' ?' + g.untracked);
      if (g.conflicts) left += p(C.red, ' ✖' + g.conflicts, true);
      if (!g.staged && !g.modified && !g.untracked && !g.conflicts) left += p(C.green, ' ✓ clean');
      left += p(C.steel, ' ─ ');
    }
    left += p(C.dim, shortPath(dir));
    if (d.pr?.number) left += p(C.steel, ' ─ ') + p(C.violet, 'PR #' + d.pr.number, true) + (d.pr.review_state ? p(C.dim, ' ' + String(d.pr.review_state).toLowerCase()) : '');
    lines.push(edge('╰', left + ' ', ' ' + p(C.dim, 'THREAT LEVEL ') + threatText + ' ' + frame('━'), '╯'));
  }
  return lines;
}

let out;
try {
  out = render();
} catch (e) {
  out = [p(C.arc, '◉ J.A.R.V.I.S', true) + p(C.dim, ' · ' + model + ' · context ' + Math.round(ctx) + '%')];
}
process.stdout.write(out.join(NL) + NL);

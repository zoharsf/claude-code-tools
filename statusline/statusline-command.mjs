#!/usr/bin/env node
// Claude Code status line.
//
// Reads everything from the JSON Claude Code passes on stdin: no network,
// no credentials, no cache file.
//
// The bar tracks the shortest rate-limit window the plan has:
//   Pro / Max  -> 5-hour window (the 7-day figure is shown as text)
//   Ultra      -> 7-day window  (there is no 5-hour window)
// Top half of each bar cell = usage, bottom half = time elapsed in the window.
// Before limits are known (start of a session) the bar shows context usage.
//
// Optional segments: STATUSLINE_EXTRAS=effort,cache

import { pathToFileURL } from 'node:url';

const RESET = '\x1b[0m';
const SEP = '  │  ';
const MAX_BAR = 60;
const MIN_BAR = 10;
const DEFAULT_COLUMNS = 120;

const WINDOWS = [
  { key: 'five_hour', label: '5h', ms: 5 * 60 * 60 * 1000 },
  { key: 'seven_day', label: '7d', ms: 7 * 24 * 60 * 60 * 1000 },
];

const fg = ([r, g, b]) => `\x1b[38;2;${r};${g};${b}m`;
const bg = ([r, g, b]) => `\x1b[48;2;${r};${g};${b}m`;
const GREEN = fg([122, 209, 154]);
const AMBER = fg([240, 179, 90]);
const RED   = fg([255, 107, 107]);
const DIM   = fg([110, 110, 110]);
const paint = (color, text) => (color ? `${color}${text}${RESET}` : text);

// --- Bar ---

// Gradient across the bar: #9CECFB -> #6025F5 -> #FF5555 -> #FF1E56
export function barRgb(i, width = MAX_BAR) {
  const stops = [
    [0x9C, 0xEC, 0xFB],
    [0x60, 0x25, 0xF5],
    [0xFF, 0x55, 0x55],
    [0xFF, 0x1E, 0x56],
  ];
  const last = Math.max(1, width - 1);
  const seg = (stops.length - 1) * (Math.min(last, Math.max(0, i)) / last);
  const idx = Math.min(Math.floor(seg), stops.length - 2);
  const t = seg - idx;
  return stops[idx].map((c, k) => Math.round(c + (stops[idx + 1][k] - c) * t));
}

// Mutes a gradient colour toward gray for the unfilled part of the bar
export function dimRgb(rgb) {
  return rgb.map(c => Math.round(c * 0.35 + 60 * 0.65));
}

export function clamp(v) {
  return (v == null || !isFinite(v)) ? 0 : Math.max(0, Math.min(100, v));
}

// Upper-half-block cells: foreground tracks topPct, background tracks bottomPct.
// At 0% nothing is lit; at 100% every cell is.
export function buildBar(topPct, bottomPct = topPct, width = MAX_BAR) {
  const filledTop = Math.round(clamp(topPct) / 100 * width);
  const filledBottom = Math.round(clamp(bottomPct) / 100 * width);
  let out = '';
  for (let i = 0; i < width; i++) {
    const base = barRgb(i, width);
    out += fg(i < filledTop ? base : dimRgb(base))
         + bg(i < filledBottom ? base : dimRgb(base)) + '▀';
  }
  return out + RESET;
}

// --- Formatting ---

// "3d04h left" / "2h53m left" / "53m left" / "resetting…"
export function formatCountdown(ms, short = false) {
  if (ms == null || !isFinite(ms) || ms <= 0) return 'resetting…';
  const totalMin = Math.ceil(ms / 60_000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  const pad = n => String(n).padStart(2, '0');
  const body = d > 0 ? `${d}d${pad(h)}h` : h > 0 ? `${h}h${pad(m)}m` : `${m}m`;
  return short ? body : `${body} left`;
}

// Accepts epoch seconds, epoch milliseconds or an ISO string
export function toMs(v) {
  if (v == null) return null;
  if (typeof v === 'number') return isFinite(v) ? (v < 1e12 ? v * 1000 : v) : null;
  const n = Number(v);
  if (isFinite(n)) return n < 1e12 ? n * 1000 : n;
  const parsed = Date.parse(v);
  return isFinite(parsed) ? parsed : null;
}

export function visibleLength(s) {
  return [...s.replace(/\x1b\[[0-9;]*m/g, '')].length;
}

// --- Rate-limit windows ---

// Returns null when the window is missing, has no usage figure, or has already reset
export function parseWindow(raw, def, now) {
  if (!raw || raw.used_percentage == null || !isFinite(Number(raw.used_percentage))) return null;
  const used = clamp(Number(raw.used_percentage));
  const resetsAt = toMs(raw.resets_at);
  if (resetsAt != null && resetsAt <= now) return null;
  const remainingMs = resetsAt != null ? resetsAt - now : null;
  const elapsed = remainingMs != null ? clamp((1 - remainingMs / def.ms) * 100) : null;
  return { label: def.label, used, remainingMs, elapsed };
}

function paceSegment(win) {
  if (win.elapsed == null) return null;
  const pace = Math.round(win.used - win.elapsed);
  const color = pace <= 0 ? GREEN : pace <= 15 ? AMBER : RED;
  const sign = pace > 0 ? '+' : pace < 0 ? '−' : '';
  return paint(color, `${sign}${Math.abs(pace)}%`);
}

function contextSegment(input) {
  const pct = input?.context_window?.used_percentage;
  if (pct == null || !isFinite(Number(pct))) return null;
  const rounded = Math.round(clamp(Number(pct)));
  const over = input?.exceeds_200k_tokens === true;
  const color = rounded >= 90 ? RED : (rounded >= 70 || over) ? AMBER : '';
  return paint(color, `ctx ${rounded}%${over ? ' >200k' : ''}`);
}

function cacheSegment(input, now) {
  const expiresAt = toMs(input?.prompt_cache?.expires_at);
  if (expiresAt == null) return null;
  return paint(DIM, expiresAt > now ? `cache ${formatCountdown(expiresAt - now, true)}` : 'cache cold');
}

// --- Layout ---

export function render(input, { now = Date.now(), columns = DEFAULT_COLUMNS, extras = new Set() } = {}) {
  const model = input?.model?.display_name || 'Claude';
  const [primary, secondary] = WINDOWS
    .map(def => parseWindow(input?.rate_limits?.[def.key], def, now))
    .filter(Boolean);

  const effort = extras.has('effort') ? input?.effort?.level : null;
  const ctx = contextSegment(input);
  const ctxPct = clamp(Number(input?.context_window?.used_percentage));

  // Each part: text, or a function of bar width for the bar itself.
  // `drop` is the order parts are removed when the terminal is too narrow (lower goes first).
  // `keep` parts are shortened to `alt` but never removed.
  const parts = [effort
    ? { text: `${model} · ${effort}`, alt: model, drop: 2, keep: true }
    : { text: model }];
  if (primary) {
    parts.push({
      bar: w => buildBar(primary.used, primary.elapsed ?? primary.used, w),
      label: `${primary.label} ${Math.round(primary.used)}%`,
    });
    const pace = paceSegment(primary);
    if (pace) parts.push({ text: pace, drop: 4 });
    if (primary.remainingMs != null) {
      parts.push({
        text: formatCountdown(primary.remainingMs),
        alt: formatCountdown(primary.remainingMs, true),
        drop: 5,
      });
    }
    if (secondary) parts.push({ text: `${secondary.label} ${Math.round(secondary.used)}%`, drop: 3 });
    if (ctx) parts.push({ text: ctx });
  } else {
    parts.push({ bar: w => buildBar(ctxPct, ctxPct, w), label: ctx ?? 'ctx –' });
  }
  if (extras.has('cache')) {
    const cache = cacheSegment(input, now);
    if (cache) parts.push({ text: cache, drop: 1 });
  }

  // Leave a 4-column margin; shrink the bar first, then shorten or drop parts.
  const budget = Math.max(20, columns - 4);
  const assemble = (list, barWidth) => list
    .map(p => (p.bar ? (barWidth > 0 ? `[${p.bar(barWidth)}]  ${p.label}` : p.label) : p.text))
    .join(SEP);
  const barRoom = list => budget - visibleLength(assemble(list, 0)) - 4;

  // Shorten or drop parts, lowest `drop` first, until `enough` is satisfied.
  const steps = [...new Set(parts.map(p => p.drop).filter(Boolean))].sort((a, b) => a - b);
  const shrink = enough => {
    let list = parts;
    for (const step of steps) {
      if (enough(list)) break;
      list = list.flatMap(p => {
        if (p.drop !== step) return [p];
        if (p.alt && p.alt !== p.text) {
          return [{ ...p, text: p.alt, alt: null, drop: p.keep ? undefined : step + 0.5 }];
        }
        return p.keep ? [{ ...p, drop: undefined }] : [];
      });
      if (enough(list)) break;
      list = list.filter(p => p.drop !== step + 0.5);
    }
    return list;
  };

  // Prefer a layout with the bar; if even a minimal bar can't fit, keep as much text as fits.
  let list = shrink(l => barRoom(l) >= MIN_BAR);
  if (barRoom(list) < MIN_BAR) list = shrink(l => visibleLength(assemble(l, 0)) <= budget);
  const room = barRoom(list);
  return assemble(list, room >= MIN_BAR ? Math.min(MAX_BAR, room) : 0);
}

// --- Main ---

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let input = {};
  try { input = JSON.parse(raw || '{}'); } catch { /* render with defaults */ }

  const columns = Number.parseInt(process.env.COLUMNS ?? '', 10) || DEFAULT_COLUMNS;
  const extras = new Set((process.env.STATUSLINE_EXTRAS ?? '').split(',').map(s => s.trim()).filter(Boolean));

  let line;
  try {
    line = render(input, { columns, extras });
  } catch (err) {
    if (process.env.DEBUG) process.stderr.write(`statusline error: ${err}\n`);
    line = input?.model?.display_name || 'Claude';
  }
  process.stdout.write(line);
}

// Only run main when executed directly (not when imported by tests).
// Always exit 0: a non-zero exit blanks the whole status line.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(() => process.stdout.write('Claude')).finally(() => process.exit(0));
}

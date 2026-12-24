#!/usr/bin/env node
// Draws the README images from the status line's real output.
// Run from anywhere: node statusline/screenshots/generate.mjs

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { render } from '../statusline-command.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// A fixed clock, so the images do not change from run to run.
const NOW = Date.UTC(2026, 0, 5, 12, 0, 0);
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const inFuture = ms => (NOW + ms) / 1000;

const CELL_W = 9;
const CELL_H = 20;
const FONT_SIZE = 15;
const PAD_X = 16;
const PAD_Y = 12;
const BACKGROUND = '#16181d';
const TEXT = '#d4d4d4';

const onTrack = {
  five_hour: { used_percentage: 40, resets_at: inFuture(2.5 * HOUR) },
  seven_day: { used_percentage: 22, resets_at: inFuture(4 * DAY) },
};

const SCENARIOS = [
  {
    file: 'wide.svg',
    columns: 160,
    extras: ['effort', 'cache'],
    input: {
      model: { display_name: 'Opus 5.6' },
      effort: { level: 'high' },
      rate_limits: onTrack,
      context_window: { used_percentage: 12 },
      prompt_cache: { expires_at: inFuture(42 * MINUTE) },
    },
  },
  {
    file: 'default.svg',
    columns: 120,
    input: {
      model: { display_name: 'Opus 5.6' },
      rate_limits: onTrack,
      context_window: { used_percentage: 12 },
    },
  },
  {
    file: 'narrow-80.svg',
    columns: 80,
    extras: ['effort', 'cache'],
    input: {
      model: { display_name: 'Opus 5.6' },
      effort: { level: 'high' },
      rate_limits: onTrack,
      context_window: { used_percentage: 12 },
      prompt_cache: { expires_at: inFuture(42 * MINUTE) },
    },
  },
  {
    file: 'narrow-50.svg',
    columns: 50,
    extras: ['effort', 'cache'],
    input: {
      model: { display_name: 'Opus 5.6' },
      effort: { level: 'high' },
      rate_limits: onTrack,
      context_window: { used_percentage: 12 },
      prompt_cache: { expires_at: inFuture(42 * MINUTE) },
    },
  },
  {
    file: 'ultra.svg',
    columns: 120,
    extras: ['effort'],
    input: {
      model: { display_name: 'Fable 5.2' },
      effort: { level: 'max' },
      rate_limits: { seven_day: { used_percentage: 61, resets_at: inFuture(3 * DAY + 4 * HOUR) } },
      context_window: { used_percentage: 34 },
    },
  },
  {
    file: 'over-pace.svg',
    columns: 120,
    input: {
      model: { display_name: 'Opus 5.6' },
      rate_limits: {
        five_hour: { used_percentage: 85, resets_at: inFuture(3 * HOUR + 10 * MINUTE) },
        seven_day: { used_percentage: 64, resets_at: inFuture(2 * DAY) },
      },
      context_window: { used_percentage: 58 },
    },
  },
  {
    file: 'context-full.svg',
    columns: 120,
    input: {
      model: { display_name: 'Sonnet 5.6' },
      rate_limits: onTrack,
      context_window: { used_percentage: 93 },
    },
  },
  {
    file: 'context-over-200k.svg',
    columns: 120,
    input: {
      model: { display_name: 'Opus 5.6' },
      rate_limits: onTrack,
      context_window: { used_percentage: 31 },
      exceeds_200k_tokens: true,
    },
  },
  {
    file: 'session-start.svg',
    columns: 120,
    extras: ['effort', 'cache'],
    input: {
      model: { display_name: 'Haiku 5.5' },
      effort: { level: 'low' },
      context_window: { used_percentage: 4 },
      prompt_cache: { expires_at: inFuture(-MINUTE) },
    },
  },
];

// Splits a line with ANSI colour codes into one entry per terminal cell.
function toCells(line) {
  const cells = [];
  let fg = null;
  let bg = null;
  for (const match of line.matchAll(/\x1b\[([0-9;]*)m|([\s\S])/gu)) {
    if (match[1] === undefined) {
      cells.push({ char: match[2], fg, bg });
      continue;
    }
    const [kind, mode, r, g, b] = match[1].split(';').map(Number);
    if (kind === 38 && mode === 2) fg = `rgb(${r},${g},${b})`;
    else if (kind === 48 && mode === 2) bg = `rgb(${r},${g},${b})`;
    else fg = bg = null;
  }
  return cells;
}

const escapeXml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function toSvg(line, columns) {
  const width = columns * CELL_W + 2 * PAD_X;
  const height = CELL_H + 2 * PAD_Y;
  const baseline = PAD_Y + CELL_H * 0.72;
  const half = CELL_H / 2;

  const shapes = toCells(line).map(({ char, fg, bg }, i) => {
    const x = PAD_X + i * CELL_W;
    if (char === '▀') {
      // An upper-half block: the foreground colour on top, the background colour below.
      return `<rect x="${x}" y="${PAD_Y}" width="${CELL_W + 0.4}" height="${half}" fill="${fg}"/>`
           + `<rect x="${x}" y="${PAD_Y + half}" width="${CELL_W + 0.4}" height="${half}" fill="${bg}"/>`;
    }
    if (char === ' ') return '';
    return `<text x="${x + CELL_W / 2}" y="${baseline}" fill="${fg ?? TEXT}">${escapeXml(char)}</text>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `
       + `viewBox="0 0 ${width} ${height}" role="img">\n`
       + `<rect width="${width}" height="${height}" rx="8" fill="${BACKGROUND}"/>\n`
       + `<g font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace" `
       + `font-size="${FONT_SIZE}" text-anchor="middle">\n${shapes.join('')}\n</g>\n</svg>\n`;
}

for (const { file, columns, extras = [], input } of SCENARIOS) {
  const line = render(input, { now: NOW, columns, extras: new Set(extras) });
  writeFileSync(join(HERE, file), toSvg(line, columns));
  console.log(`${file.padEnd(24)} ${line.replace(/\x1b\[[0-9;]*m/g, '')}`);
}

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildBar, clamp, formatCountdown, parseWindow, render, toMs, visibleLength,
} from './statusline-command.mjs';

const NOW = Date.UTC(2026, 0, 1, 12, 0, 0);
const HOUR = 60 * 60 * 1000;
const FIVE_HOUR = { key: 'five_hour', label: '5h', ms: 5 * HOUR };
const plain = s => s.replace(/\x1b\[[0-9;]*m/g, '');

test('clamp keeps percentages between 0 and 100', () => {
  assert.equal(clamp(-5), 0);
  assert.equal(clamp(42), 42);
  assert.equal(clamp(250), 100);
  assert.equal(clamp(undefined), 0);
  assert.equal(clamp(NaN), 0);
});

test('formatCountdown picks days, hours or minutes', () => {
  assert.equal(formatCountdown(3 * 24 * HOUR + 4 * HOUR), '3d04h left');
  assert.equal(formatCountdown(2 * HOUR + 53 * 60_000), '2h53m left');
  assert.equal(formatCountdown(53 * 60_000), '53m left');
  assert.equal(formatCountdown(53 * 60_000, true), '53m');
  assert.equal(formatCountdown(0), 'resetting…');
});

test('toMs accepts seconds, milliseconds and ISO strings', () => {
  assert.equal(toMs(1_767_268_800), 1_767_268_800_000);
  assert.equal(toMs(1_767_268_800_000), 1_767_268_800_000);
  assert.equal(toMs('2026-01-01T12:00:00Z'), NOW);
  assert.equal(toMs(null), null);
  assert.equal(toMs('not a date'), null);
});

test('parseWindow works out usage and time elapsed', () => {
  const win = parseWindow({ used_percentage: 40, resets_at: (NOW + 2.5 * HOUR) / 1000 }, FIVE_HOUR, NOW);
  assert.deepEqual(win, { label: '5h', used: 40, remainingMs: 2.5 * HOUR, elapsed: 50 });
});

test('parseWindow ignores a window that is missing or has already reset', () => {
  assert.equal(parseWindow(undefined, FIVE_HOUR, NOW), null);
  assert.equal(parseWindow({ resets_at: NOW + HOUR }, FIVE_HOUR, NOW), null);
  assert.equal(parseWindow({ used_percentage: 40, resets_at: NOW - 1 }, FIVE_HOUR, NOW), null);
});

test('buildBar is as wide as asked', () => {
  assert.equal(visibleLength(buildBar(50, 50, 20)), 20);
});

test('render shows the rate-limit window when one is known', () => {
  const line = plain(render({
    model: { display_name: 'Claude' },
    rate_limits: { five_hour: { used_percentage: 40, resets_at: (NOW + 2.5 * HOUR) / 1000 } },
    context_window: { used_percentage: 12 },
  }, { now: NOW, columns: 120 }));

  assert.match(line, /^Claude/);
  assert.match(line, /5h 40%/);
  assert.match(line, /−10%/);
  assert.match(line, /2h30m left/);
  assert.match(line, /ctx 12%/);
});

test('render falls back to context usage before limits are known', () => {
  const line = plain(render({ context_window: { used_percentage: 12 } }, { now: NOW }));

  assert.match(line, /ctx 12%/);
  assert.doesNotMatch(line, /5h/);
});

test('render never exceeds a narrow terminal', () => {
  const input = {
    model: { display_name: 'Claude' },
    effort: { level: 'high' },
    rate_limits: {
      five_hour: { used_percentage: 40, resets_at: (NOW + 2.5 * HOUR) / 1000 },
      seven_day: { used_percentage: 20, resets_at: (NOW + 48 * HOUR) / 1000 },
    },
    context_window: { used_percentage: 12 },
  };
  for (const columns of [40, 60, 80, 120, 200]) {
    const line = render(input, { now: NOW, columns, extras: new Set(['effort']) });
    assert.ok(visibleLength(line) <= columns, `${visibleLength(line)} > ${columns}`);
  }
});

# claude-code-tools

Small tools I use with [Claude Code](https://claude.com/claude-code).

## Status line

`statusline/statusline-command.mjs` is a status line that shows how fast you are using your rate limit, not just how much of it is gone.

![The status line at its default width](statusline/screenshots/default.svg)

Reading it left to right:

- **Model**, and the effort level if you ask for it
- **The bar.** The top half of each cell is how much of the rate-limit window you have used. The bottom half is how much of the window's time has passed. When the top runs ahead of the bottom, you are on course to run out early.
- **`5h 40%`**: usage in the window the bar tracks
- **`−10%`**: pace, which is usage minus time elapsed. Green at or below zero, amber up to +15, red above that.
- **`2h30m left`**: time until the window resets
- **`7d 22%`**: the longer window, as text
- **`ctx 12%`**: how full the context window is

### What it looks like

The images below are drawn from the script's real output by `statusline/screenshots/generate.mjs`. The model names and figures in them are sample data.

**Pro and Max plans.** The bar tracks the 5-hour window, and the 7-day figure is shown as text. Here 40% is used with half the window gone, so the pace is 10 points under.

![Pro and Max plans: the bar tracks the 5-hour window](statusline/screenshots/default.svg)

**Ultra plan.** There is no 5-hour window, so the bar tracks the 7-day one. Here the effort level is switched on and the pace is slightly over, in amber.

![Ultra plan: the bar tracks the 7-day window](statusline/screenshots/ultra.svg)

**Using the limit too fast.** 85% is used with over three hours still to go. The top of the bar is far ahead of the bottom and the pace turns red.

![Over pace: usage far ahead of time elapsed](statusline/screenshots/over-pace.svg)

**Context nearly full.** The context figure turns amber from 70% and red from 90%.

![Context window at 93 percent, shown in red](statusline/screenshots/context-full.svg)

**A large context window.** Past 200,000 tokens the context figure turns amber and says so, even when the percentage is low.

![Context over 200k tokens, flagged in amber](statusline/screenshots/context-over-200k.svg)

**Start of a session.** Before the rate limits are known, the bar shows context usage instead. This one also has the cache part switched on, with the prompt cache expired.

![Start of a session: the bar shows context usage](statusline/screenshots/session-start.svg)

**A wide terminal, 160 columns.** Everything fits: effort level, a full-length bar and the prompt cache countdown.

![A 160 column terminal with every part shown](statusline/screenshots/wide.svg)

**A slim terminal, 80 columns.** With the same data and settings, the bar shrinks and the least important parts go first: the cache countdown, the effort level and the 7-day figure.

![An 80 column terminal with a shorter bar and fewer parts](statusline/screenshots/narrow-80.svg)

**A very slim terminal, 50 columns.** Only the model, a short bar, the usage figure and the context figure are left. The line never wraps.

![A 50 column terminal with only the essential parts](statusline/screenshots/narrow-50.svg)

### What it reads

Only the JSON that Claude Code passes to a status line command on standard input: `model`, `rate_limits`, `context_window`, and optionally `effort` and `prompt_cache`. It makes no network calls, reads no credentials and writes no files.

### Install

It needs Node.js and has no dependencies.

```bash
curl -o ~/.claude/statusline-command.mjs \
  https://raw.githubusercontent.com/zoharsf/claude-code-tools/main/statusline/statusline-command.mjs
```

Then add this to `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node ~/.claude/statusline-command.mjs",
    "refreshInterval": 30
  }
}
```

### Optional parts

Set `STATUSLINE_EXTRAS` in the command to add them:

```json
"command": "STATUSLINE_EXTRAS=effort,cache node ~/.claude/statusline-command.mjs"
```

- `effort`: the effort level, next to the model name
- `cache`: time until the prompt cache expires, or `cache cold`

### Tests

```bash
node --test statusline/
node statusline/screenshots/generate.mjs   # redraw the images
```

## Licence

MIT

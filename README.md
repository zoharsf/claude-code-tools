# claude-code-tools

Small tools I use with [Claude Code](https://claude.com/claude-code).

## Status line

`statusline/statusline-command.mjs` is a status line that shows how fast you are using your rate limit, not just how much of it is gone.

```
Claude · high  │  [▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀]  5h 40%  │  −10%  │  2h30m left  │  7d 22%  │  ctx 12%
```

Reading it left to right:

- **Model**, and the effort level if you ask for it
- **The bar.** The top half of each cell is how much of the rate-limit window you have used. The bottom half is how much of the window's time has passed. When the top runs ahead of the bottom, you are on course to run out early.
- **`5h 40%`**: usage in the window the bar tracks
- **`−10%`**: pace, which is usage minus time elapsed. Green at or below zero, amber up to +15, red above that.
- **`2h30m left`**: time until the window resets
- **`7d 22%`**: the longer window, as text
- **`ctx 12%`**: how full the context window is. Amber from 70%, red from 90%.

Before the rate limits are known, at the start of a session, the bar shows context usage instead.

On a narrow terminal the bar shrinks first, then the less important parts are shortened or dropped, so the line never wraps.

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
```

## Licence

MIT

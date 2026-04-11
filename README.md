# headless-twitter

**Headless Twitter/X reader. Zero mutations. Raw output.**

Uses Playwright to intercept Twitter's GraphQL XHR responses directly. Login once, reuse session forever. Strictly read-only.

## Install

### Via npm (recommended)

```bash
npm install -g headless-twitter
npx playwright install chromium
```

Then:

```bash
headless-twitter twitter timeline '' 20
```

### From source

```bash
git clone https://github.com/om-ashish-soni/headless-twitter.git
cd headless-twitter
npm install
npx playwright install chromium
node index.js twitter timeline '' 20
```

## Setup (one-time login)

```bash
node index.js twitter timeline '' 0 --setup
```

Opens a visible Chrome window. Log into Twitter manually. Session saved to `~/.headless-twitter/sessions/twitter/`.

All future runs are headless — no re-auth needed.

## Usage

```bash
# Home timeline (top 20 tweets)
node index.js twitter timeline '' 20

# Following feed
node index.js twitter following '' 10

# Search
node index.js twitter search "rust cli tools" 15

# User tweets
node index.js twitter user "@karpathy" 10

# JSON output (for piping)
node index.js twitter timeline '' 20 --json
```

## Architecture

```
4-layer read-only enforcement:

Layer 1 — Network:    block all non-GET requests
Layer 2 — DOM:        freeze click/submit/input events via JS injection
Layer 3 — Code:       no page.click(), page.fill(), page.submit() calls
Layer 4 — Session:    persistent browser state (cookies, localStorage)
```

## What it does

- Reads your Twitter timeline, Following feed, search results, or any user's tweets
- Uses Playwright persistent sessions (login once, reuse forever)
- Intercepts Twitter's GraphQL XHR responses directly (no DOM scraping)
- Strictly read-only: all POST/PUT/DELETE/PATCH requests blocked at network level

## What it NEVER does

- Click any button, link, or interactive element
- Submit any form
- Like, retweet, follow, or bookmark
- Send any POST/PUT/DELETE/PATCH request
- Type into any input field
- Modify any state on Twitter

## Environment Variables

| Var | Default | Description |
|-----|---------|-------------|
| `HT_SESSION_DIR` | `~/.headless-twitter/sessions/twitter/` | Browser session path |

## Output

### TUI (default)

```
====================================================================================================
  Twitter Feed
====================================================================================================

[1] @author

  Tweet text wrapped at 110 chars per line
  continued...

  📍 https://x.com/i/web/status/...
  ❤️  2,580 | 🔄 320 | 💬 85
  📅 Fri Apr 10 17:49:10 +0000 2026
----------------------------------------------------------------------------------------------------
```

### JSON (`--json`)

```json
{
  "source": "twitter",
  "mode": "timeline",
  "count": 10,
  "tweets": [
    {
      "id": "...",
      "text": "...",
      "author": "@karpathy",
      "likes": 2580,
      "retweets": 320,
      "replies": 85,
      "time": "...",
      "url": "..."
    }
  ]
}
```

## Claude Code Integration

Use as Claude Code skill. Claude can directly call:

```javascript
search_tweets(query="golang", limit=15)
fetch_tweets_timeline(limit=20)
fetch_user_tweets(username="@gvanrossum", limit=10)
fetch_following(limit=20)
```

Example: "Fetch latest tweets about Rust and summarize discussions"

Claude automatically invokes the functions and analyzes results.

## Requirements

- Node.js >= 18.0.0
- Playwright + Chromium

## License

MIT

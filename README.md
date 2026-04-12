# headless-twitter

**Twitter/X reader via Chrome CDP. TypeScript. Zero mutations. Read-only.**

Connects to your logged-in Chrome via CDP. Intercepts Twitter's GraphQL responses directly. No API keys. No scraping. No Selenium.

## Install

```bash
npm install -g headless-twitter
```

No browser download needed — uses your existing Chrome.

## Usage

```bash
# Home timeline (English only)
headless-twitter twitter timeline '' 20 --lang en

# Search
headless-twitter twitter search "rust cli tools" 15 --lang en

# User tweets
headless-twitter twitter user "@karpathy" 10

# Following feed, JSON output
headless-twitter twitter following '' 20 --json

# All languages (no filter)
headless-twitter twitter timeline '' 20
```

On first run:
1. Copies your Chrome profile to `~/.config/google-chrome-debug/`
2. Launches Chrome with CDP debug port (9222)
3. Connects, opens a tab, reads tweets, closes the tab
4. Chrome stays running — subsequent runs connect instantly

## Options

| Flag | Description |
|------|-------------|
| `--lang LANG` | Filter by language code (`en`, `es`, `ja`, `hi`, etc.) |
| `--cdp-url URL` | CDP endpoint (default: `http://localhost:9222`) |
| `--json` | JSON output instead of TUI |
| `--debug` | Show XHR endpoints and extraction details |
| `--help` | Show help |

## Architecture

```
src/
  types.ts      — Tweet and Config interfaces
  cli.ts        — Argument parsing and validation
  browser.ts    — CDP connect + Chrome auto-launch
  extract.ts    — GraphQL response → Tweet[]
  guards.ts     — Read-only enforcement + auto-scroll
  format.ts     — TUI and JSON formatters
  index.ts      — Main orchestrator
```

```
3-layer read-only enforcement:

Layer 1 — Network:  block all non-GET requests via request interception
Layer 2 — DOM:      freeze click/submit/input events via JS injection
Layer 3 — Code:     no page.click(), page.fill(), page.submit() calls
```

## What it NEVER does

- Click, type, submit, like, retweet, follow, or bookmark
- Send POST/PUT/DELETE/PATCH requests
- Modify any state on Twitter
- Download or bundle a browser

## Development

```bash
git clone https://github.com/om-ashish-soni/headless-twitter.git
cd headless-twitter
npm install
npm run build
node dist/index.js twitter timeline '' 10 --lang en
```

## Requirements

- Node.js >= 18
- Chrome/Chromium installed and logged into Twitter

## License

MIT

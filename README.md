# headless-twitter

Headless Twitter/X reader with AI-powered topic filtering and translation.

**Playwright + GitHub Copilot LLM. Strictly read-only. Zero mutations.**

```
Fetch tweets (Playwright XHR)
    |
    v
Score by relevance (Copilot LLM)
    |
    v
Translate non-English (same LLM call)
    |
    v
Output (TUI / JSON)
```

## What it does

- Reads your Twitter timeline, Following feed, search results, or any user's tweets
- Uses Playwright persistent sessions (login once, reuse forever)
- Intercepts Twitter's GraphQL XHR responses directly (no DOM scraping)
- Optionally filters tweets by topic relevance using GitHub Copilot LLM
- Translates non-English tweets to English in the same LLM call
- Strictly read-only: all POST/PUT/DELETE/PATCH requests are blocked at network level

## Architecture

```
4-layer read-only enforcement:

Layer 1 — Network:  block all non-GET requests (except GraphQL reads)
Layer 2 — DOM:      freeze click/submit/input events via JS injection
Layer 3 — Code:     no page.click(), page.fill(), page.submit() calls
Layer 4 — Stderr:   log every intercepted mutation attempt
```

## Install

```bash
git clone https://github.com/om-ashish-soni/headless-twitter.git
cd headless-twitter
npm install
npx playwright install chromium
```

## Setup (one-time login)

```bash
node index.js twitter timeline '' 0 --setup
```

This opens a visible Chrome window. Log into Twitter manually. Session saved to `~/.headless-twitter/sessions/twitter/`. All future runs are headless.

## Usage

```bash
# Home timeline (top 20)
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

### With AI filtering

```bash
# Filter using config.json topics
node index.js twitter timeline '' 10 --filter

# Filter with runtime override
node index.js twitter search "AI" 10 --filter "only agentic AI and harness engineering"

# Filter + JSON
node index.js twitter following '' 10 --filter --json
```

## Config

Edit `config.json` to set your default topics:

```json
{
  "topics": ["AI/ML", "LLMs", "open source tools", "Rust", "Go"],
  "exclude": ["spam", "giveaways", "engagement bait"],
  "min_relevance_score": 6,
  "translate_to_english": true,
  "prompt_override": ""
}
```

| Field | Description |
|-------|-------------|
| `topics` | Topics you care about (used for scoring) |
| `exclude` | Topics to reject |
| `min_relevance_score` | Threshold 1-10 (tweets below this are dropped) |
| `translate_to_english` | Translate non-English tweets (true/false) |
| `prompt_override` | Permanent custom filter instruction |

## LLM Auth

The filter uses GitHub Copilot API. Auth options (in priority order):

1. **Env var**: `export GITHUB_TOKEN=ghu_...`
2. **secondmem config**: reads from `~/.secondmem/config.toml` automatically
3. **Model override**: `export HT_MODEL=gpt-4o`

## Environment Variables

| Var | Default | Description |
|-----|---------|-------------|
| `GITHUB_TOKEN` | — | GitHub Copilot token |
| `HT_MODEL` | `claude-haiku-4.5` | LLM model for filtering |
| `HT_SESSION_DIR` | `~/.headless-twitter/sessions/twitter/` | Browser session path |
| `HT_CONFIG` | `./config.json` | Filter config path |
| `HT_COPILOT_CONFIG` | `~/.secondmem/config.toml` | Copilot auth config path |

## Output

### TUI (default)

```
====================================================================================================
  Twitter Feed (Filtered by AI)
====================================================================================================

[1] @karpathy [Relevance: 10/10]

  The most important skill in AI engineering is not prompt engineering.
  It's harness engineering.

  > Directly covers harness engineering concept by the originator

  URL: https://x.com/i/web/status/...
  Likes: 2,580 | RTs: 320 | Replies: 85
  Fri Apr 10 17:49:10 +0000 2026
----------------------------------------------------------------------------------------------------
```

### JSON (`--json`)

```json
{
  "source": "twitter",
  "mode": "timeline",
  "filtered": true,
  "count": 10,
  "tweets": [
    {
      "id": "...",
      "text": "...",
      "author": "karpathy",
      "likes": 2580,
      "retweets": 320,
      "replies": 85,
      "time": "...",
      "url": "...",
      "links": [],
      "relevance_score": 10,
      "filter_reason": "...",
      "translated": false
    }
  ]
}
```

## How filtering works

1. Playwright fetches ~60 tweets via XHR interception
2. All tweets sent in one batch to Copilot LLM (claude-haiku-4.5)
3. LLM returns relevance score (1-10) + reason + English translation per tweet
4. Tweets below `min_relevance_score` are dropped
5. Remaining tweets sorted by relevance descending
6. Non-English tweets have `text` replaced with translation, original saved in `original_text`

Single LLM call. ~70 tokens per tweet. 50 tweets = ~3500 input tokens.

## What is NOT allowed

This agent will never:
- Click any button, link, or interactive element
- Submit any form
- Like, retweet, follow, or bookmark
- Send any POST/PUT/DELETE/PATCH request (except Twitter's GraphQL reads)
- Type into any input field
- Modify any state on Twitter

## Requirements

- Node.js >= 18.0.0
- Playwright + Chromium
- GitHub Copilot subscription (for `--filter` only)

## License

MIT

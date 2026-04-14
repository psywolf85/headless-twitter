import { Config } from './types';
import { VALID_BROWSERS } from './platform';

const VALID_MODES = ['timeline', 'following', 'search', 'user', 'list', 'bookmarks'] as const;

function getArgValue(flag: string, fallback: string): string {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

export function showHelp(): void {
  console.log(`
headless-twitter v3.0 — Twitter/X reader via Chrome CDP. Zero mutations. Raw output.

USAGE:
  headless-twitter [SOURCE] [MODE] [QUERY] [LIMIT] [OPTIONS]

ARGUMENTS:
  SOURCE    twitter (default)
  MODE      timeline | following | search | user | list | bookmarks
  QUERY     search term or username (required for search/user/list modes)
  LIMIT     number of tweets (default: 20, max: 100)

OPTIONS:
  --cdp-url URL          CDP endpoint (default: http://localhost:9222)
  --browser NAME         browser to use: chrome | chromium | brave | edge
  --lang LANG            filter tweets by language (en, es, ja, hi, zh, ko)
  --json                 output as JSON instead of formatted table
  --card                 output as ASCII cards (default)
  --no-card              output as standard list instead of ASCII cards
  --max-scrolls N        max auto-scrolls (default: 3)
  --scroll-delay MS      delay between scrolls (default: 1500)
  --debug                show XHR responses and extraction details
  --help                 show this message

EXAMPLES:
  headless-twitter twitter timeline '' 20
  headless-twitter twitter search "rust cli" 15
  headless-twitter twitter user "@gvanrossum" 10 --lang en
  headless-twitter twitter following '' 20 --json
  headless-twitter twitter timeline '' 20 --browser brave --max-scrolls 5

ARGUMENT MODES:
  timeline    - Your home feed
  following   - Accounts you follow
  search      - Search by keyword (requires QUERY)
  user        - User's tweets (requires QUERY, e.g., @username)
  list        - Twitter List (requires QUERY, e.g., @username/list-name)
  bookmarks   - Your bookmarked tweets

HOW IT WORKS:
  1. Connects to your running browser via CDP (auto-launches if needed)
  2. Opens a new tab, navigates to Twitter
  3. Intercepts GraphQL XHR responses (no DOM scraping)
  4. Closes the tab. Browser stays running.

FIRST RUN:
  Your browser must be logged into Twitter/X. On first run, the tool:
  - Copies your browser profile to a debug directory
  - Launches the browser with --remote-debugging-port=9222
  - Reuses it for all subsequent runs
  Supports: Chrome, Chromium, Brave, Edge (package manager, Snap, Flatpak, Homebrew, app bundle)

ENVIRONMENT:
  BROWSER_PATH           override browser binary path (skips auto-detection)
  CDP_URL                override default CDP endpoint (alternative to --cdp-url)

READ-ONLY:
  • Blocks all POST/PUT/DELETE/PATCH requests
  • Freezes click/submit/input events
  • Reads GraphQL responses directly

READ-ONLY ENFORCEMENT:
  Layer 1: Network - Blocks all non-GET HTTP requests at CDP level
  Layer 2: DOM     - Freezes all interaction events via JS injection
  Layer 3: Code    - Zero mutation calls in source code
`);
}

export function parseArgs(): Config {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    showHelp();
    process.exit(0);
  }

  const mode = (process.argv[3] || 'timeline') as Config['mode'];
  if (!VALID_MODES.includes(mode)) {
    console.error(`Error: Invalid mode '${mode}'. Valid: ${VALID_MODES.join(', ')}`);
    process.exit(1);
  }

  const limit = parseInt(process.argv[5] || '20');
  if (isNaN(limit) || limit < 1) {
    console.error(`Error: LIMIT must be a positive number, got '${process.argv[5]}'`);
    process.exit(1);
  }
  if (limit > 100) {
    console.error(`Error: LIMIT max is 100, got ${limit}`);
    process.exit(1);
  }

  const query = process.argv[4] || '';
  if ((mode === 'search' || mode === 'user' || mode === 'list') && !query) {
    console.error(`Error: MODE '${mode}' requires QUERY argument`);
    process.exit(1);
  }

  const langRaw = getArgValue('--lang', '');
  const browserRaw = getArgValue('--browser', '');
  if (browserRaw && !VALID_BROWSERS.includes(browserRaw)) {
    console.error(`Error: Invalid --browser '${browserRaw}'. Valid: ${VALID_BROWSERS.join(', ')}`);
    process.exit(1);
  }

  const maxScrolls = parseInt(getArgValue('--max-scrolls', '3'));
  const scrollDelay = parseInt(getArgValue('--scroll-delay', '1500'));

  if (isNaN(maxScrolls) || maxScrolls < 1) {
    console.error(`Error: --max-scrolls must be a positive number, got '${maxScrolls}'`);
    process.exit(1);
  }
  if (isNaN(scrollDelay) || scrollDelay < 500) {
    console.error(`Error: --scroll-delay must be at least 500ms, got '${scrollDelay}'`);
    process.exit(1);
  }

  return {
    source: process.argv[2] || 'twitter',
    mode,
    query,
    limit,
    lang: langRaw ? langRaw.toLowerCase() : null,
    cdpUrl: getArgValue('--cdp-url', process.env.CDP_URL || 'http://localhost:9222'),
    json: process.argv.includes('--json'),
    card: !process.argv.includes('--no-card'),
    debug: process.argv.includes('--debug'),
    browser: browserRaw || null,
    retryCount: 1,
    maxScrolls,
    scrollDelay,
  };
}

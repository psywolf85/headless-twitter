#!/usr/bin/env node

// ─────────────────────────────────────────────────────────────────────────────
// headless-twitter — Headless Twitter/X reader. Zero mutations. Raw output.
// https://github.com/om-ashish-soni/headless-twitter
// ─────────────────────────────────────────────────────────────────────────────

const { chromium } = require('playwright');
const path = require('path');
const os = require('os');

// ─── Help Message ───────────────────────────────────────────────────────────

function showHelp() {
  console.log(`
headless-twitter — Headless Twitter/X reader. Zero mutations. Raw output.

USAGE:
  node index.js [SOURCE] [MODE] [QUERY] [LIMIT] [OPTIONS]

ARGUMENTS:
  SOURCE    twitter (default)
  MODE      timeline | following | search | user (default: timeline)
  QUERY     search term or username (required for search/user modes)
  LIMIT     number of tweets (default: 20, max: 100)

OPTIONS:
  --setup   login to Twitter (interactive, one-time only)
  --json    output as JSON instead of formatted table
  --debug   show XHR responses and extraction details (troubleshooting)
  --help    show this message

EXAMPLES:
  node index.js twitter timeline '' 20
  node index.js twitter search "rust cli" 15
  node index.js twitter user "@gvanrossum" 10
  node index.js twitter following '' 20 --json
  node index.js twitter timeline '' 0 --setup

SETUP (one-time):
  node index.js twitter timeline '' 0 --setup
  → Opens visible Chrome window. Log in manually.
  → Session saved to ~/.headless-twitter/sessions/twitter/

SESSION:
  Reused for all future runs. Set HT_SESSION_DIR to use alternate session.

READ-ONLY:
  • No mutations allowed (blocks POST/PUT/DELETE/PATCH)
  • Can't interact with page (no clicks, no typing, no forms)
  • Reads Twitter's GraphQL responses directly
`);
}

// ─── CLI Args ───────────────────────────────────────────────────────────────

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  showHelp();
  process.exit(0);
}

const SOURCE = process.argv[2] || 'twitter';
const MODE   = process.argv[3] || 'timeline'; // timeline | following | search | user
const QUERY  = process.argv[4] || '';
const LIMIT  = parseInt(process.argv[5] || '20');
const SETUP  = process.argv.includes('--setup');
const JSON_OUT = process.argv.includes('--json');
const DEBUG  = process.argv.includes('--debug');

// ─── Input Validation ────────────────────────────────────────────────────────

const VALID_MODES = ['timeline', 'following', 'search', 'user'];
if (!VALID_MODES.includes(MODE)) {
  console.error(`Error: Invalid mode '${MODE}'`);
  console.error(`Valid modes: ${VALID_MODES.join(', ')}`);
  process.exit(1);
}

if (isNaN(LIMIT) || LIMIT < 0) {
  console.error(`Error: LIMIT must be a non-negative number, got '${process.argv[5]}'`);
  process.exit(1);
}

if (LIMIT === 0 && !SETUP) {
  console.error(`Error: LIMIT 0 only allowed with --setup flag`);
  process.exit(1);
}

if (LIMIT > 100) {
  console.error(`Error: LIMIT max is 100, got ${LIMIT}`);
  process.exit(1);
}

if ((MODE === 'search' || MODE === 'user') && !QUERY) {
  console.error(`Error: MODE '${MODE}' requires QUERY argument`);
  console.error(`Usage: node index.js twitter ${MODE} "<query>" [LIMIT]`);
  process.exit(1);
}

// ─── Paths ──────────────────────────────────────────────────────────────────

const SESSION_DIR = process.env.HT_SESSION_DIR
  || path.join(os.homedir(), '.headless-twitter', 'sessions', SOURCE);

// ─── Read-Only Guards ───────────────────────────────────────────────────────

async function installReadOnlyGuards(page) {
  // Block all non-GET requests
  await page.route('**/*', (route, request) => {
    const method = request.method().toUpperCase();
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      route.abort('blockedbyclient');
      return;
    }
    route.continue();
  });

  // Freeze interactive elements
  await page.addInitScript(() => {
    const BLOCKED = ['click', 'submit', 'input', 'change', 'keydown', 'keypress', 'keyup'];
    const orig = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function(type, listener, opts) {
      if (BLOCKED.includes(type)) {
        return orig.call(this, type, () => {}, opts);
      }
      return orig.call(this, type, listener, opts);
    };
    HTMLFormElement.prototype.submit = () => {};
    HTMLFormElement.prototype.requestSubmit = () => {};
  });
}

// ─── XHR Interception ───────────────────────────────────────────────────────

async function interceptXHR(page) {
  const captured = [];
  const urls = new Set();

  page.on('response', async (response) => {
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('application/json')) return;

    const url = response.url();
    if (!urls.has(url)) {
      urls.add(url);
      if (DEBUG) {
        console.error(`[DEBUG] XHR: ${url.substring(0, 100)}`);
      }
    }

    try {
      const json = await response.json();
      captured.push(json);
    } catch (_) {}
  });

  if (DEBUG) {
    setTimeout(() => {
      console.error(`[DEBUG] Total XHR endpoints: ${urls.size}`);
      console.error(`[DEBUG] Captured responses: ${captured.length}`);
    }, 2000);
  }

  return captured;
}

// ─── Tweet Extraction ───────────────────────────────────────────────────────

function extractTweetsFromGraphQL(data) {
  const tweets = [];
  const seen = new Set();
  let tweetNodeCount = 0;
  let tweetWithVisCount = 0;

  const walk = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 20) return;

    // Handle TweetWithVisibilityResults wrapper
    if (obj.__typename === 'TweetWithVisibilityResults' && obj.tweet) {
      tweetWithVisCount++;
      const merged = { ...obj.tweet, core: obj.core || obj.tweet.core };
      walk(merged, depth + 1);
      return;
    }

    if (obj.__typename === 'Tweet' && obj.legacy) {
      tweetNodeCount++;
      const t = obj.legacy;
      if (seen.has(t.id_str)) return;
      seen.add(t.id_str);

      let author = 'unknown';
      const userLegacy = obj.core?.user_results?.result?.legacy;
      if (userLegacy && userLegacy.screen_name) {
        author = userLegacy.screen_name;
      }

      tweets.push({
        id:       t.id_str,
        text:     t.full_text,
        author:   author,
        likes:    t.favorite_count || 0,
        retweets: t.retweet_count || 0,
        replies:  t.reply_count || 0,
        time:     t.created_at,
        url:      `https://x.com/i/web/status/${t.id_str}`,
      });
    }

    Object.values(obj).forEach(v => walk(v, depth + 1));
  };
  walk(data);

  if (DEBUG) {
    console.error(`[DEBUG] Extract: found ${tweetWithVisCount} TweetWithVisibilityResults, ${tweetNodeCount} Tweet nodes, ${tweets.length} complete tweets`);
  }

  return tweets;
}

// ─── Scroll ─────────────────────────────────────────────────────────────────

async function autoScroll(page, { maxScrolls = 5, delayMs = 1500 } = {}) {
  for (let i = 0; i < maxScrolls; i++) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2));
    await page.waitForTimeout(delayMs);
  }
}

// ─── Output Formatters ──────────────────────────────────────────────────────

function formatTweetsForTUI(tweets, limit = 20, mode = 'timeline', query = '') {
  const lines = [];
  lines.push('\n' + '═'.repeat(120));

  // Header with context
  let title = '📊 Twitter Feed';
  if (mode === 'search') title = `🔍 Search: "${query}"`;
  if (mode === 'user') title = `👤 User: ${query}`;
  if (mode === 'following') title = '👥 Following';

  lines.push(`  ${title}`);
  lines.push('═'.repeat(120) + '\n');

  const displayed = tweets.slice(0, limit);

  if (displayed.length === 0) {
    lines.push('  (no tweets found)');
    lines.push('\n  Tips:');
    if (mode === 'search') {
      lines.push('    • Try a different search term');
      lines.push('    • Check spelling and filters');
    } else if (mode === 'user') {
      lines.push('    • User may not exist or have no tweets');
      lines.push('    • Try @username format');
    } else if (mode === 'timeline') {
      lines.push('    • Session may be expired, try: npm run setup');
      lines.push('    • Or wait a moment and retry');
    }
    lines.push('');
  } else {
    displayed.forEach((tweet, idx) => {
      lines.push(`[${idx + 1}] @${tweet.author}`);
      lines.push('');

      const wrapped = tweet.text.split('\n').flatMap(line => {
        const matches = line.match(/.{1,110}/g);
        return matches || [line];
      });
      wrapped.forEach(line => {
        lines.push(`  ${line}`);
      });
      lines.push('');

      lines.push(`  📍 ${tweet.url}`);
      lines.push(`  ❤️  ${tweet.likes.toLocaleString()} | 🔄 ${tweet.retweets.toLocaleString()} | 💬 ${tweet.replies.toLocaleString()}`);
      lines.push(`  📅 ${tweet.time}`);
      lines.push('─'.repeat(120));
    });
  }

  return lines.join('\n');
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function run() {
  try {
    // Check if session exists (unless doing setup)
    const fs = require('fs');
    const path = require('path');
    const defaultProfile = path.join(SESSION_DIR, 'Default');
    if (!SETUP && !fs.existsSync(defaultProfile)) {
      console.error(`Error: Twitter session not found`);
      console.error('');
      console.error('First time setup required. Run:');
      console.error('  npm run setup');
      console.error('');
      console.error('Or manually:');
      console.error('  node index.js twitter timeline \'\' 0 --setup');
      process.exit(1);
    }

    const context = await chromium.launchPersistentContext(SESSION_DIR, {
      headless: !SETUP,
      args: [
        '--no-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-extensions',
      ],
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    });

    const page = await context.newPage();
    await installReadOnlyGuards(page);
    const captured = await interceptXHR(page);

    const urls = {
      timeline: 'https://twitter.com/home',
      search:   `https://twitter.com/search?q=${encodeURIComponent(QUERY)}&f=live`,
      user:     `https://twitter.com/${QUERY}`,
      following: 'https://twitter.com/following',
    };

    const gotoUrl = urls[MODE] || urls.timeline;
    if (DEBUG) console.error(`[DEBUG] Navigating to: ${gotoUrl}`);

    await page.goto(gotoUrl, { waitUntil: 'networkidle', timeout: 30000 });
    if (DEBUG) console.error(`[DEBUG] Page loaded`);

    await autoScroll(page, { maxScrolls: 3, delayMs: 1500 });
    if (DEBUG) console.error(`[DEBUG] Scrolling complete`);

    await page.waitForTimeout(2000);
    if (DEBUG) console.error(`[DEBUG] Wait complete, before extraction`);

    if (DEBUG) {
      // Check page content
      const pageTitle = await page.title();
      const tweetElements = await page.evaluate(() => {
        return document.querySelectorAll('[data-testid="tweet"]').length;
      });
      console.error(`[DEBUG] Page title: ${pageTitle}`);
      console.error(`[DEBUG] Tweet elements in DOM: ${tweetElements}`);
    }

    const tweets = [];
    for (const data of captured) {
      tweets.push(...extractTweetsFromGraphQL(data));
      if (tweets.length >= LIMIT) break;
    }

    // Output
    const result = tweets.slice(0, LIMIT);
    if (JSON_OUT) {
      process.stdout.write(JSON.stringify({
        source: SOURCE,
        mode: MODE,
        query: QUERY,
        count: result.length,
        tweets: result,
      }));
    } else {
      process.stdout.write(formatTweetsForTUI(result, LIMIT, MODE, QUERY));
    }

    await context.close();
  } catch (e) {
    process.stderr.write(`Error: ${e.message}\n`);
    process.exit(1);
  }
}

run();

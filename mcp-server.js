#!/usr/bin/env node

/**
 * headless-twitter MCP Server
 * Exposes tweet fetching functions to Claude
 */

const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { execSync, spawn } = require('child_process');

const SESSION_DIR = process.env.HT_SESSION_DIR
  || path.join(os.homedir(), '.headless-twitter', 'sessions', 'twitter');
const USE_CHROME = process.env.HT_USE_CHROME === '1' || process.env.HT_USE_CHROME === 'true';
const CDP_URL = process.env.HT_CDP_URL || 'http://localhost:9222';
const CHROME_DEBUG_DIR = path.join(os.homedir(), '.config', 'google-chrome-debug');
const CHROME_DEFAULT_DIR = path.join(os.homedir(), '.config', 'google-chrome');

// ─── Core Functions ─────────────────────────────────────────────────────────

async function installReadOnlyGuards(page) {
  await page.route('**/*', (route, request) => {
    const method = request.method().toUpperCase();
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      route.abort('blockedbyclient');
      return;
    }
    route.continue();
  });

  await page.addInitScript(() => {
    const BLOCKED = ['click', 'submit', 'input', 'change', 'keydown', 'keypress', 'keyup'];
    const orig = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function(type, listener, opts) {
      if (BLOCKED.includes(type)) return orig.call(this, type, () => {}, opts);
      return orig.call(this, type, listener, opts);
    };
    HTMLFormElement.prototype.submit = () => {};
    HTMLFormElement.prototype.requestSubmit = () => {};
  });
}

async function interceptXHR(page) {
  const captured = [];
  page.on('response', async (response) => {
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('application/json')) return;
    try {
      const json = await response.json();
      captured.push(json);
    } catch (_) {}
  });
  return captured;
}

function extractTweetsFromGraphQL(data) {
  const tweets = [];
  const seen = new Set();

  const walk = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 20) return;

    if (obj.__typename === 'TweetWithVisibilityResults' && obj.tweet) {
      const merged = { ...obj.tweet, core: obj.core || obj.tweet.core };
      walk(merged, depth + 1);
      return;
    }

    if (obj.__typename === 'Tweet' && obj.legacy) {
      const t = obj.legacy;
      if (seen.has(t.id_str)) return;
      seen.add(t.id_str);

      let author = 'unknown';
      const userResult = obj.core?.user_results?.result;
      const screenName = userResult?.legacy?.screen_name
        || userResult?.core?.screen_name;
      if (screenName) {
        author = screenName;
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
  return tweets;
}

async function autoScroll(page, { maxScrolls = 3, delayMs = 1500 } = {}) {
  for (let i = 0; i < maxScrolls; i++) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2));
    await page.waitForTimeout(delayMs);
  }
}

// ─── Chrome CDP Auto-Launch ─────────────────────────────────────────────────

function findChromeBinary() {
  for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium-browser', 'chromium']) {
    try { execSync(`which ${bin}`, { stdio: 'ignore' }); return bin; } catch (_) {}
  }
  return null;
}

function isCdpReachable(url) {
  try { execSync(`curl -s --max-time 2 ${url}/json/version`, { stdio: 'ignore' }); return true; } catch (_) { return false; }
}

function ensureDebugProfile() {
  if (fs.existsSync(path.join(CHROME_DEBUG_DIR, 'Default'))) return true;
  if (!fs.existsSync(path.join(CHROME_DEFAULT_DIR, 'Default'))) return false;
  fs.mkdirSync(CHROME_DEBUG_DIR, { recursive: true });
  execSync(`cp -r "${CHROME_DEFAULT_DIR}/Default" "${CHROME_DEBUG_DIR}/Default"`);
  try { execSync(`cp "${CHROME_DEFAULT_DIR}/Local State" "${CHROME_DEBUG_DIR}/Local State"`); } catch (_) {}
  return true;
}

async function autoLaunchChrome(cdpUrl) {
  if (isCdpReachable(cdpUrl)) return;
  const port = new URL(cdpUrl).port || '9222';
  const bin = findChromeBinary();
  if (!bin) throw new Error('Chrome/Chromium not found in PATH');
  if (!ensureDebugProfile()) throw new Error('No Chrome profile found to copy');
  try { execSync('killall -9 chrome google-chrome chromium 2>/dev/null'); } catch (_) {}
  try { fs.unlinkSync(path.join(CHROME_DEBUG_DIR, 'SingletonLock')); } catch (_) {}
  const child = spawn(bin, [
    `--remote-debugging-port=${port}`, '--remote-allow-origins=*',
    `--user-data-dir=${CHROME_DEBUG_DIR}`, '--no-first-run', '--restore-last-session',
  ], { stdio: 'ignore', detached: true });
  child.unref();
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 500));
    if (isCdpReachable(cdpUrl)) return;
  }
  throw new Error('Chrome launched but CDP not responding after 15s');
}

// ─── Fetch Tweets ──────────────────────────────────────────────────────────

async function fetchTweets(mode, query, limit) {
  try {
    let browser = null;
    let context;
    let page;

    if (USE_CHROME) {
      await autoLaunchChrome(CDP_URL);
      browser = await chromium.connectOverCDP(CDP_URL);
      context = browser.contexts()[0];
      if (!context) throw new Error('No browser context found in Chrome');
      page = await context.newPage();
    } else {
      context = await chromium.launchPersistentContext(SESSION_DIR, {
        headless: true,
        args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--disable-extensions'],
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      });
      page = await context.newPage();
    }

    await installReadOnlyGuards(page);
    const captured = await interceptXHR(page);

    const urls = {
      timeline: 'https://twitter.com/home',
      search:   `https://twitter.com/search?q=${encodeURIComponent(query)}&f=live`,
      user:     `https://twitter.com/${query}`,
      following: 'https://twitter.com/following',
    };

    await page.goto(urls[mode] || urls.timeline, { waitUntil: 'networkidle', timeout: 30000 });
    await autoScroll(page);
    await page.waitForTimeout(2000);

    const tweets = [];
    for (const data of captured) {
      tweets.push(...extractTweetsFromGraphQL(data));
      if (tweets.length >= limit) break;
    }

    if (USE_CHROME) {
      await page.close();
      browser.close();
    } else {
      await context.close();
    }

    return tweets.slice(0, limit);
  } catch (error) {
    throw new Error(`Failed to fetch tweets: ${error.message}`);
  }
}

// ─── MCP Tools ──────────────────────────────────────────────────────────────

const tools = [
  {
    name: 'fetch_tweets_timeline',
    description: 'Fetch tweets from your home timeline',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          description: 'Number of tweets to fetch (default: 20, max: 100)',
          default: 20,
        },
      },
    },
  },
  {
    name: 'search_tweets',
    description: 'Search for tweets by query',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query (e.g., "golang", "ai agents")',
        },
        limit: {
          type: 'number',
          description: 'Number of tweets to fetch (default: 15, max: 100)',
          default: 15,
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'fetch_user_tweets',
    description: 'Fetch tweets from a specific user',
    inputSchema: {
      type: 'object',
      properties: {
        username: {
          type: 'string',
          description: 'Twitter username (with or without @)',
        },
        limit: {
          type: 'number',
          description: 'Number of tweets to fetch (default: 10, max: 100)',
          default: 10,
        },
      },
      required: ['username'],
    },
  },
  {
    name: 'fetch_following',
    description: 'Fetch tweets from accounts you follow',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          description: 'Number of tweets to fetch (default: 20, max: 100)',
          default: 20,
        },
      },
    },
  },
];

// ─── Tool Handlers ──────────────────────────────────────────────────────────

async function handleToolCall(name, input) {
  const limit = Math.min(input.limit || 20, 100);

  switch (name) {
    case 'fetch_tweets_timeline':
      return await fetchTweets('timeline', '', limit);

    case 'search_tweets':
      if (!input.query) throw new Error('query is required');
      return await fetchTweets('search', input.query, limit);

    case 'fetch_user_tweets':
      if (!input.username) throw new Error('username is required');
      const username = input.username.startsWith('@') ? input.username : `@${input.username}`;
      return await fetchTweets('user', username, limit);

    case 'fetch_following':
      return await fetchTweets('following', '', limit);

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ─── Export for Claude Code ────────────────────────────────────────────────

module.exports = {
  tools,
  handleToolCall,
};

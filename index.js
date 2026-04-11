#!/usr/bin/env node

// ─────────────────────────────────────────────────────────────────────────────
// headless-twitter — Headless Twitter/X reader. Zero mutations. Raw output.
// https://github.com/om-ashish-soni/headless-twitter
// ─────────────────────────────────────────────────────────────────────────────

const { chromium } = require('playwright');
const path = require('path');
const os = require('os');

// ─── CLI Args ───────────────────────────────────────────────────────────────

const SOURCE = process.argv[2] || 'twitter';
const MODE   = process.argv[3] || 'timeline'; // timeline | following | search | user
const QUERY  = process.argv[4] || '';
const LIMIT  = parseInt(process.argv[5] || '20');
const SETUP  = process.argv.includes('--setup');
const JSON_OUT = process.argv.includes('--json');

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

// ─── Tweet Extraction ───────────────────────────────────────────────────────

function extractTweetsFromGraphQL(data) {
  const tweets = [];
  const seen = new Set();

  const walk = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 20) return;

    // Handle TweetWithVisibilityResults wrapper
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

function formatTweetsForTUI(tweets, limit = 20) {
  const lines = [];
  lines.push('\n' + '═'.repeat(120));
  lines.push('  📊 Twitter Feed');
  lines.push('═'.repeat(120) + '\n');

  tweets.slice(0, limit).forEach((tweet, idx) => {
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

  return lines.join('\n');
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function run() {
  try {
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

    await page.goto(urls[MODE] || urls.timeline, { waitUntil: 'networkidle', timeout: 30000 });
    await autoScroll(page, { maxScrolls: 3, delayMs: 1500 });
    await page.waitForTimeout(2000);

    const tweets = [];
    for (const data of captured) {
      tweets.push(...extractTweetsFromGraphQL(data));
      if (tweets.length >= LIMIT) break;
    }

    // Output
    if (JSON_OUT) {
      process.stdout.write(JSON.stringify({
        source: SOURCE,
        mode: MODE,
        query: QUERY,
        count: tweets.slice(0, LIMIT).length,
        tweets: tweets.slice(0, LIMIT),
      }));
    } else {
      process.stdout.write(formatTweetsForTUI(tweets, LIMIT));
    }

    await context.close();
  } catch (e) {
    process.stderr.write(`Error: ${e.message}\n`);
    process.exit(1);
  }
}

run();

#!/usr/bin/env node

// ─────────────────────────────────────────────────────────────────────────────
// headless-twitter — Read-only Twitter/X agent with AI filtering & translation
// https://github.com/om-ashish-soni/headless-twitter
//
// Zero mutations. Playwright XHR interception. Copilot LLM scoring.
// ─────────────────────────────────────────────────────────────────────────────

const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

// ─── CLI Args ───────────────────────────────────────────────────────────────

const SOURCE = process.argv[2] || 'twitter';
const MODE   = process.argv[3] || 'timeline'; // timeline | following | search | user
const QUERY  = process.argv[4] || '';
const LIMIT  = parseInt(process.argv[5] || '20');
const SETUP  = process.argv.includes('--setup');
const JSON_OUT = process.argv.includes('--json');

// --filter or --filter "custom topic query"
const FILTER_IDX = process.argv.indexOf('--filter');
const FILTER_ON  = FILTER_IDX !== -1;
const FILTER_QUERY = (FILTER_IDX !== -1 && process.argv[FILTER_IDX + 1] && !process.argv[FILTER_IDX + 1].startsWith('--'))
  ? process.argv[FILTER_IDX + 1]
  : '';

// ─── Paths ──────────────────────────────────────────────────────────────────

const PROJECT_DIR = __dirname;
const SESSION_DIR = process.env.HT_SESSION_DIR
  || path.join(os.homedir(), '.headless-twitter', 'sessions', SOURCE);
const CONFIG_PATH = process.env.HT_CONFIG
  || path.join(PROJECT_DIR, 'config.json');
const COPILOT_CONFIG = process.env.HT_COPILOT_CONFIG
  || path.join(os.homedir(), '.secondmem', 'config.toml');

// ─── Copilot LLM Filter ────────────────────────────────────────────────────

function loadFilterConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch (e) {
    return { topics: [], exclude: [], min_relevance_score: 6, translate_to_english: true, prompt_override: '' };
  }
}

function parseTOML(text) {
  const result = {};
  let section = '';
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const sectionMatch = trimmed.match(/^\[(.+)\]$/);
    if (sectionMatch) { section = sectionMatch[1]; result[section] = result[section] || {}; continue; }
    const kvMatch = trimmed.match(/^(\w+)\s*=\s*'(.*)'$/);
    if (kvMatch && section) { result[section][kvMatch[1]] = kvMatch[2]; }
  }
  return result;
}

function getLLMCredentials() {
  // Priority: env vars > config.toml > copilot config
  if (process.env.GITHUB_TOKEN) {
    return {
      github_token: process.env.GITHUB_TOKEN,
      model: process.env.HT_MODEL || 'claude-haiku-4.5',
    };
  }
  try {
    const toml = parseTOML(fs.readFileSync(COPILOT_CONFIG, 'utf8'));
    return {
      github_token: toml.copilot?.github_token || '',
      model: toml.copilot?.model || 'claude-haiku-4.5',
    };
  } catch (e) {
    return { github_token: '', model: 'claude-haiku-4.5' };
  }
}

async function getCopilotSessionToken(githubToken) {
  const res = await fetch('https://api.github.com/copilot_internal/v2/token', {
    headers: {
      'Authorization': `token ${githubToken}`,
      'Accept': 'application/json',
      'User-Agent': 'headless-twitter/1.0',
    },
  });
  if (!res.ok) throw new Error(`Copilot token exchange failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return data.token;
}

async function callCopilotLLM(sessionToken, model, systemPrompt, userPrompt) {
  const res = await fetch('https://api.githubcopilot.com/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${sessionToken}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Copilot-Integration-Id': 'vscode-chat',
      'Editor-Version': 'vscode/1.99.0',
      'Editor-Plugin-Version': 'copilot-chat/0.25.0',
      'Openai-Intent': 'conversation-panel',
      'User-Agent': 'headless-twitter/1.0',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.1,
      max_tokens: 4096,
    }),
  });
  if (!res.ok) throw new Error(`Copilot API error: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

async function filterTweetsWithLLM(tweets) {
  const config = loadFilterConfig();
  const creds = getLLMCredentials();

  if (!creds.github_token) {
    process.stderr.write('[FILTER] No Copilot token found. Set GITHUB_TOKEN env or configure ~/.secondmem/config.toml. Skipping filter.\n');
    return tweets;
  }

  process.stderr.write(`[FILTER] Authenticating with Copilot (${creds.model})...\n`);
  const sessionToken = await getCopilotSessionToken(creds.github_token);

  const topicsStr = config.topics.length > 0 ? config.topics.join(', ') : 'general tech';
  const excludeStr = config.exclude.length > 0 ? config.exclude.join(', ') : 'none';
  const minScore = config.min_relevance_score || 6;
  const runtimeOverride = FILTER_QUERY || config.prompt_override || '';
  const translateEnabled = config.translate_to_english !== false;

  let systemPrompt;
  if (translateEnabled) {
    systemPrompt = `You are a tweet relevance scorer and translator. You receive a batch of tweets and a list of topics the user cares about.

For each tweet, output a JSON array with one object per tweet:
{ "id": "<tweet_id>", "score": <1-10>, "reason": "<one-line reason>", "translated": "<English translation or null>" }

Rules:
- Score 1 = completely irrelevant, 10 = perfectly on-topic.
- If the tweet is NOT in English, set "translated" to the full English translation of the tweet text.
- If the tweet IS already in English, set "translated" to null.
- Keep translations accurate and natural. Preserve technical terms, URLs, and @mentions as-is.
- Only output the JSON array, no other text. No markdown fences.`;
  } else {
    systemPrompt = `You are a tweet relevance scorer. You receive a batch of tweets and a list of topics the user cares about.

For each tweet, output a JSON array with one object per tweet:
{ "id": "<tweet_id>", "score": <1-10>, "reason": "<one-line reason>" }

Score 1 = completely irrelevant, 10 = perfectly on-topic.
Only output the JSON array, no other text. No markdown fences.`;
  }

  const tweetSummaries = tweets.map((t, i) =>
    `[${i}] id=${t.id} | @${t.author} | ${t.text.slice(0, 280)}`
  ).join('\n');

  let userPrompt = `TOPICS I CARE ABOUT: ${topicsStr}
TOPICS TO EXCLUDE: ${excludeStr}`;

  if (runtimeOverride) {
    userPrompt += `\nADDITIONAL FILTER: ${runtimeOverride}`;
  }

  userPrompt += `\n\nTWEETS:\n${tweetSummaries}`;

  process.stderr.write(`[FILTER] Scoring ${tweets.length} tweets against topics: ${topicsStr}\n`);
  if (runtimeOverride) {
    process.stderr.write(`[FILTER] Runtime filter: "${runtimeOverride}"\n`);
  }

  const response = await callCopilotLLM(sessionToken, creds.model, systemPrompt, userPrompt);

  let scores;
  try {
    const cleaned = response.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    scores = JSON.parse(cleaned);
  } catch (e) {
    process.stderr.write(`[FILTER] Failed to parse LLM response, returning all tweets. Error: ${e.message}\n`);
    process.stderr.write(`[FILTER] Raw response: ${response.slice(0, 500)}\n`);
    return tweets;
  }

  const scoreMap = new Map();
  for (const s of scores) {
    scoreMap.set(String(s.id), s);
  }

  const filtered = [];
  const rejected = [];
  for (const tweet of tweets) {
    const info = scoreMap.get(String(tweet.id));
    const score = info?.score || 0;
    tweet.relevance_score = score;
    tweet.filter_reason = info?.reason || '';
    if (info?.translated) {
      tweet.original_text = tweet.text;
      tweet.text = info.translated;
      tweet.translated = true;
    } else {
      tweet.translated = false;
    }
    if (score >= minScore) {
      filtered.push(tweet);
    } else {
      rejected.push(tweet);
    }
  }

  filtered.sort((a, b) => b.relevance_score - a.relevance_score);

  process.stderr.write(`[FILTER] Result: ${filtered.length} kept, ${rejected.length} filtered out (threshold: ${minScore}/10)\n`);
  if (rejected.length > 0) {
    process.stderr.write(`[FILTER] Rejected:\n`);
    rejected.forEach(t => {
      process.stderr.write(`  - [${t.relevance_score}/10] "${t.text.slice(0, 60)}..." (${t.filter_reason})\n`);
    });
  }

  return filtered;
}

// ─── Read-Only Guards ───────────────────────────────────────────────────────

async function installReadOnlyGuards(page) {
  // LAYER 1: Block all mutating network requests
  await page.route('**/*', (route, request) => {
    const method = request.method().toUpperCase();
    const url = request.url();

    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      // Allow auth/session flows (needed to stay logged in)
      if (url.includes('user_flow') || url.includes('onboarding') || url.includes('auth') || url.includes('oauth')) {
        route.continue();
        return;
      }
      // Allow GraphQL reads (Twitter uses POST for reads)
      if (url.includes('graphql') && !url.includes('user_flow')) {
        route.continue();
        return;
      }
      route.abort('blockedbyclient');
      return;
    }
    route.continue();
  });

  // LAYER 2: Freeze interactive elements via JS injection
  await page.addInitScript(() => {
    const BLOCKED_EVENTS = ['click', 'submit', 'input', 'change', 'keydown', 'keypress', 'keyup'];
    const originalAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function(type, listener, options) {
      if (BLOCKED_EVENTS.includes(type)) {
        const wrappedListener = function(e) {
          if (e.isTrusted) {
            e.stopImmediatePropagation();
            e.preventDefault();
            return;
          }
          return listener.call(this, e);
        };
        return originalAddEventListener.call(this, type, wrappedListener, options);
      }
      return originalAddEventListener.call(this, type, listener, options);
    };

    HTMLFormElement.prototype.submit = () => {};
    HTMLFormElement.prototype.requestSubmit = () => {};
  });
}

// ─── XHR Interception ───────────────────────────────────────────────────────

async function interceptXHR(page) {
  const captured = [];

  page.on('response', async (response) => {
    const url = response.url();
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('application/json')) return;

    try {
      const json = await response.json();
      captured.push({ url, data: json, timestamp: Date.now() });
    } catch (_) {}
  });

  return captured;
}

// ─── Tweet Extraction ───────────────────────────────────────────────────────

function extractUrlsFromText(text) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  return (text.match(urlRegex) || []).map(u => u.replace(/[.,;:)]+$/, ''));
}

function extractTweetsFromGraphQL(data) {
  const tweets = [];
  const seen = new Set();

  const walk = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 20) return;

    if (obj.__typename === 'Tweet' && obj.legacy) {
      const t = obj.legacy;
      if (seen.has(t.id_str)) return;
      seen.add(t.id_str);

      let author = 'unknown';

      const userLegacy = obj.core?.user_results?.result?.legacy;
      if (userLegacy && userLegacy.screen_name) {
        author = userLegacy.screen_name;
      }

      if (author === 'unknown' && obj.user && obj.user.screen_name) {
        author = obj.user.screen_name;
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
        links:    extractUrlsFromText(t.full_text),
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

// ─── TUI Output ─────────────────────────────────────────────────────────────

function formatTweetsForTUI(tweets, limit = 10) {
  const lines = [];
  const hasScores = tweets.some(t => t.relevance_score !== undefined);

  lines.push('\n' + '='.repeat(100));
  lines.push(hasScores ? '  Twitter Feed (Filtered by AI)' : '  Twitter Feed');
  lines.push('='.repeat(100) + '\n');

  tweets.slice(0, limit).forEach((tweet, idx) => {
    const scoreTag = hasScores ? ` [Relevance: ${tweet.relevance_score}/10]` : '';
    const transTag = tweet.translated ? ' [Translated]' : '';
    lines.push(`[${idx + 1}] @${tweet.author}${scoreTag}${transTag}`);
    lines.push('');

    const wrapped = tweet.text.split('\n').flatMap(line => {
      const matches = line.match(/.{1,95}/g);
      return matches || [line];
    });
    wrapped.forEach(line => {
      lines.push(`  ${line}`);
    });
    lines.push('');

    if (hasScores && tweet.filter_reason) {
      lines.push(`  > ${tweet.filter_reason}`);
      lines.push('');
    }

    if (tweet.links.length > 0) {
      lines.push('  Links:');
      tweet.links.forEach(link => {
        lines.push(`    ${link}`);
      });
      lines.push('');
    }

    lines.push(`  URL: ${tweet.url}`);
    lines.push(`  Likes: ${tweet.likes.toLocaleString()} | RTs: ${tweet.retweets.toLocaleString()} | Replies: ${tweet.replies.toLocaleString()}`);
    lines.push(`  ${tweet.time}`);
    lines.push('-'.repeat(100));
  });

  return lines.join('\n');
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function run() {
  // Ensure session dir exists
  fs.mkdirSync(SESSION_DIR, { recursive: true });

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
      timeline:  'https://twitter.com/home',
      following: 'https://twitter.com/home',
      search:    `https://twitter.com/search?q=${encodeURIComponent(QUERY)}&f=live`,
      user:      `https://twitter.com/${QUERY}`,
    };

    await page.goto(urls[MODE], { waitUntil: 'networkidle', timeout: 30000 });

    // Switch to Following tab if needed
    if (MODE === 'following') {
      await page.evaluate(() => {
        const tabs = document.querySelectorAll('[role="tab"]');
        for (const tab of tabs) {
          if (tab.textContent.trim() === 'Following') {
            tab.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, isTrusted: false }));
            break;
          }
        }
      });
      await page.waitForTimeout(3000);
    }

    await autoScroll(page, { maxScrolls: 3, delayMs: 1500 });
    await page.waitForTimeout(2000);

    const tweets = [];
    for (const { data } of captured) {
      tweets.push(...extractTweetsFromGraphQL(data));
      if (tweets.length >= LIMIT * 3) break;
    }

    // Apply LLM filter if --filter is set
    let finalTweets = tweets;
    if (FILTER_ON && !SETUP) {
      try {
        finalTweets = await filterTweetsWithLLM(tweets);
      } catch (e) {
        process.stderr.write(`[FILTER] LLM filter failed: ${e.message}. Returning unfiltered.\n`);
        finalTweets = tweets;
      }
    }

    // Output
    if (!SETUP) {
      if (JSON_OUT) {
        process.stdout.write(JSON.stringify({
          source: SOURCE,
          mode: MODE,
          query: QUERY,
          filtered: FILTER_ON,
          count: finalTweets.slice(0, LIMIT).length,
          tweets: finalTweets.slice(0, LIMIT),
        }, null, 2));
      } else {
        process.stdout.write(formatTweetsForTUI(finalTweets, LIMIT));
      }
    }

    await context.close();
  } catch (e) {
    process.stderr.write(JSON.stringify({ error: e.message }));
    process.exit(1);
  }
}

run();

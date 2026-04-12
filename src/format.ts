import { Tweet, Config } from './types';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const ITALIC = '\x1b[3m';
const UNDERLINE = '\x1b[4m';

const YELLOW = '\x1b[38;5;226m';
const CYAN = '\x1b[38;5;51m';
const MAGENTA = '\x1b[38;5;201m';
const GREEN = '\x1b[38;5;82m';
const RED = '\x1b[38;5;203m';
const BLUE = '\x1b[38;5;75m';
const ORANGE = '\x1b[38;5;208m';
const PINK = '\x1b[38;5;219m';
const WHITE = '\x1b[38;5;15m';
const GRAY = '\x1b[38;5;242m';
const LIGHT_GRAY = '\x1b[38;5;250m';

function bold(s: string) { return BOLD + s + RESET; }
function cyan(s: string) { return CYAN + s + RESET; }
function yellow(s: string) { return YELLOW + s + RESET; }
function green(s: string) { return GREEN + s + RESET; }
function red(s: string) { return RED + s + RESET; }
function magenta(s: string) { return MAGENTA + s + RESET; }
function orange(s: string) { return ORANGE + s + RESET; }
function pink(s: string) { return PINK + s + RESET; }
function dim(s: string) { return DIM + s + RESET; }
function gray(s: string) { return GRAY + s + RESET; }
function white(s: string) { return WHITE + s + RESET; }

export function formatJSON(tweets: Tweet[], config: Config): string {
  return JSON.stringify({
    source: config.source,
    mode: config.mode,
    query: config.query,
    count: tweets.length,
    tweets,
  });
}

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatEngagement(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
}

function truncateUrl(url: string, maxLen = 40): string {
  if (url.length <= maxLen) return url;
  return url.substring(0, maxLen - 3) + '...';
}

export function formatTUI(tweets: Tweet[], config: Config): string {
  const W = process.stdout.columns || 120;
  const lines: string[] = [];

  const titles: Record<string, string> = {
    timeline: magenta('🐦') + ' ' + bold('Home'),
    search: magenta('🔍') + ' ' + bold(`Search: "${config.query}"`),
    user: magenta('👤') + ' ' + bold(config.query),
    following: magenta('👥') + ' ' + bold('Following'),
  };

  lines.push('');
  lines.push(gray('┌' + '─'.repeat(W - 2) + '┐'));
  lines.push(gray('│') + ' ' + bold('headless-twitter').padStart(W - 4) + gray(' │'));
  lines.push(gray('├' + '─'.repeat(W - 2) + '┤'));
  lines.push(gray('│') + ' ' + (titles[config.mode] || titles.timeline).padStart(W - 4) + gray(' │'));
  lines.push(gray('└' + '─'.repeat(W - 2) + '┘'));
  lines.push('');

  if (tweets.length === 0) {
    lines.push(red('  ✖ ') + bold('No tweets found'));
    lines.push('');
    return lines.join('\n');
  }

  const disp = config.sortBy
    ? [...tweets].sort((a, b) => {
        const key = config.sortBy as keyof Tweet;
        return (b[key] as number) - (a[key] as number);
      }).slice(0, config.limit)
    : tweets.slice(0, config.limit);

  disp.forEach((tweet, idx) => {
    const isRetweet = tweet.text.startsWith('RT @');
    const authorColor = idx < 3 ? yellow : (idx < 10 ? cyan : white);

    lines.push(authorColor('@' + tweet.author) + dim(' · ') + gray(formatTimeAgo(tweet.time)));

    const text = isRetweet ? tweet.text.replace(/^RT @[^:]+: /, '') : tweet.text;
    const wrapped = text.split('\n').flatMap((line: string) => {
      const matches = line.match(/.{1,100}/g);
      return matches || [line];
    });
    wrapped.forEach((line: string) => {
      lines.push('  ' + line);
    });

    if (isRetweet) {
      lines.push('  ' + dim('↺ ') + gray('retweeted'));
    }

    const stats = [
      tweet.likes > 0 ? pink('♥') + ' ' + formatEngagement(tweet.likes) : null,
      tweet.retweets > 0 ? green('↻') + ' ' + formatEngagement(tweet.retweets) : null,
      tweet.replies > 0 ? cyan('○') + ' ' + formatEngagement(tweet.replies) : null,
    ].filter(Boolean).join(dim('  │  '));

    lines.push('  ' + stats);
    lines.push('  ' + dim('🔗 ') + cyan(truncateUrl(tweet.url)));

    if (idx < disp.length - 1) {
      lines.push(gray('  ├' + '─'.repeat(W - 4) + '┤'));
    }
  });

  lines.push('');
  lines.push(dim(`  Showing ${disp.length} of ${tweets.length} tweets`) + gray(' │ ') + cyan('🐦 @headless-twitter'));

  return lines.join('\n');
}
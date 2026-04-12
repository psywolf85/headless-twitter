import { Tweet, Config } from './types';

export function formatJSON(tweets: Tweet[], config: Config): string {
  return JSON.stringify({
    source: config.source,
    mode: config.mode,
    query: config.query,
    count: tweets.length,
    tweets,
  });
}

export function formatTUI(tweets: Tweet[], config: Config): string {
  const lines: string[] = [];
  lines.push('\n' + '═'.repeat(120));

  const titles: Record<string, string> = {
    timeline: '📊 Twitter Feed',
    search: `🔍 Search: "${config.query}"`,
    user: `👤 User: ${config.query}`,
    following: '👥 Following',
  };
  lines.push(`  ${titles[config.mode] || titles.timeline}`);
  lines.push('═'.repeat(120) + '\n');

  if (tweets.length === 0) {
    lines.push('  (no tweets found)');
    lines.push('');
  } else {
    tweets.forEach((tweet, idx) => {
      lines.push(`[${idx + 1}] @${tweet.author}`);
      lines.push('');

      const wrapped = tweet.text.split('\n').flatMap((line: string) => {
        const matches = line.match(/.{1,110}/g);
        return matches || [line];
      });
      wrapped.forEach((line: string) => lines.push(`  ${line}`));
      lines.push('');

      lines.push(`  📍 ${tweet.url}`);
      lines.push(`  ❤️  ${tweet.likes.toLocaleString()} | 🔄 ${tweet.retweets.toLocaleString()} | 💬 ${tweet.replies.toLocaleString()}`);
      lines.push(`  📅 ${tweet.time}`);
      lines.push('─'.repeat(120));
    });
  }

  return lines.join('\n');
}

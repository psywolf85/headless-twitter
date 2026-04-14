import { Tweet, Config } from './types';

export function formatJSON(tweets: Tweet[], config: Config, stats?: any): string {
  const output: any = {
    source: config.source,
    mode: config.mode,
    query: config.query,
    count: tweets.length,
    tweets,
  };
  
  if (stats) {
    output.stats = stats;
  }
  
  return JSON.stringify(output, null, 2);
}

function formatLikes(num: number): string {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'm';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num.toString();
}

function formatTime(date: Date | undefined): string {
  if (!date) return 'unknown';
  return date.toLocaleString();
}

export function formatCards(tweets: Tweet[]): string {
  const lines: string[] = [''];
  const width = 76;
  
  tweets.forEach((tweet, idx) => {
    const cardIdx = `#${idx + 1}`;
    const author = `@${tweet.author}`;
    const engagement = `♥ ${formatLikes(tweet.likes)}   ↺ ${formatLikes(tweet.retweets)}   ◎ ${formatLikes(tweet.replies)}`;
    
    // Header line 1: #1 @author
    const headerLeft = ` ${cardIdx}  ${author}`;
    const headerRight = tweet.is_retweet ? ' (RT)' : '';
    const headerPadding = ' '.repeat(Math.max(0, width - headerLeft.length - headerRight.length - 2));
    
    lines.push('┌' + '─'.repeat(width - 2) + '┐');
    lines.push(`│${headerLeft}${headerPadding}${headerRight} │`);
    
    // Header line 2: Engagement
    const engPadding = ' '.repeat(Math.max(0, width - engagement.length - 7));
    lines.push(`│     ${engagement}${engPadding} │`);
    lines.push('│' + ' '.repeat(width - 2) + '│');
    
    // Content
    const contentLines = tweet.text.split('\n');
    contentLines.forEach(line => {
      const wrapped = line.match(/.{1,70}/g) || [line];
      wrapped.forEach(w => {
        const p = ' '.repeat(Math.max(0, width - w.length - 5));
        lines.push(`│  ${w}${p} │`);
      });
    });
    
    lines.push('│' + ' '.repeat(width - 2) + '│');
    
    // Footer: URL and time
    const timeStr = formatTime(tweet.created_at);
    const footerLeft = `→ ${tweet.url}`;
    const footerRight = `📅 ${timeStr}`;
    const footerPadding = ' '.repeat(Math.max(0, width - footerLeft.length - footerRight.length - 5));
    
    lines.push(`│  ${footerLeft}${footerPadding}${footerRight} │`);
    lines.push('└' + '─'.repeat(width - 2) + '┘');
    lines.push('');
  });
  
  return lines.join('\n');
}

export function formatTUI(tweets: Tweet[], config: Config): string {
  if (config.card) {
    return formatCards(tweets);
  }
  
  const lines: string[] = [];
  lines.push('\n' + '═'.repeat(120));
  
  const titles: Record<string, string> = {
    timeline: '📊 Twitter Feed',
    search: `🔍 Search: "${config.query}"`,
    user: `👤 User: ${config.query}`,
    following: '👥 Following',
    list: `📋 List: ${config.query}`,
    bookmarks: '🔖 Bookmarks',
  };
  
  lines.push(`  ${titles[config.mode] || titles.timeline}`);
  lines.push('═'.repeat(120) + '\n');
  
  if (tweets.length === 0) {
    lines.push('  (no tweets found)');
    lines.push('');
  } else {
    tweets.forEach((tweet, idx) => {
      lines.push(`[${idx + 1}] @${tweet.author}${tweet.is_retweet ? ' (RT)' : ''}`);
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
      
      if (tweet.reply_to) {
        lines.push(`  ↩️  Reply to: @${tweet.reply_to.author}`);
      }
      
      lines.push('─'.repeat(120));
    });
  }
  
  return lines.join('\n');
}

export function formatStats(stats: any): string {
  return [
    '\n' + '─'.repeat(60),
    '📊 Extraction Statistics:',
    '─'.repeat(60),
    `  GraphQL responses processed: ${stats.totalGraphQLResponses}`,
    `  Tweet nodes found: ${stats.tweetNodesFound}`,
    `  Tweets with visibility: ${stats.tweetsWithVisibility}`,
    `  Null responses skipped: ${stats.nullResponses}`,
    `  Final tweet count: ${stats.finalTweetCount}`,
    '─'.repeat(60) + '\n',
  ].join('\n');
}

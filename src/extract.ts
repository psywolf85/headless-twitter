import { Tweet } from './types';

export function extractTweetsFromGraphQL(
  data: any, 
  debug: boolean = false
): { tweets: Tweet[]; stats: any } {
  const tweets: Tweet[] = [];
  const seen = new Set<string>();
  let tweetNodeCount = 0;
  let tweetWithVisCount = 0;
  let nullCount = 0;
  
  const walk = (obj: any, depth = 0): void => {
    if (!obj || typeof obj !== 'object' || depth > 25) {
      if (!obj && depth < 20) nullCount++;
      return;
    }
    
    // Handle TweetWithVisibilityResults wrapper
    if (obj.__typename === 'TweetWithVisibilityResults' && obj.tweet) {
      tweetWithVisCount++;
      const merged = { ...obj.tweet, core: obj.core || obj.tweet.core };
      walk(merged, depth + 1);
      return;
    }
    
    // Handle Tweet node
    if (obj.__typename === 'Tweet' && obj.legacy) {
      tweetNodeCount++;
      const t = obj.legacy;
      
      // Skip duplicates
      if (seen.has(t.id_str)) return;
      seen.add(t.id_str);
      
      // Extract author info
      let author = 'unknown';
      let authorId: string | undefined;
      
      const userResult = obj.core?.user_results?.result;
      if (userResult) {
        author = userResult.legacy?.screen_name || 'unknown';
        authorId = userResult.rest_id;
      }
      
      // Extract quoted tweet if present
      let quotedTweet: Tweet | null = null;
      if (t.extended_entities?.quoted_status_id_str) {
        // Quoted tweet data would need separate extraction
        // For now, just note it
      }
      
      // Extract reply info
      let replyTo: Tweet | null = null;
      if (t.in_reply_to_screen_name && t.in_reply_to_status_id_str) {
        // Reply to another tweet
        replyTo = {
          id: t.in_reply_to_status_id_str,
          text: '', // Would need separate extraction
          author: t.in_reply_to_screen_name,
          lang: 'unknown',
          likes: 0,
          retweets: 0,
          replies: 0,
          time: '',
          url: `https://x.com/i/web/status/${t.in_reply_to_status_id_str}`
        };
      }
      
      // Check if this is a retweet
      const isRetweet = !!t.retweeted_status_id_str || !!(obj as any).retweeted;
      
      tweets.push({
        id: t.id_str,
        text: t.full_text || '',
        author,
        author_id: authorId,
        lang: t.lang || 'unknown',
        likes: t.favorite_count || 0,
        retweets: t.retweet_count || 0,
        replies: t.reply_count || 0,
        time: t.created_at || '',
        url: `https://x.com/i/web/status/${t.id_str}`,
        created_at: parseTwitterDate(t.created_at),
        is_retweet: isRetweet,
        quoted_tweet: quotedTweet,
        reply_to: replyTo,
      });
    }
    
    // Recursively process child objects
    Object.values(obj).forEach(v => {
      if (Array.isArray(v)) {
        v.forEach(item => walk(item, depth + 1));
      } else if (typeof v === 'object') {
        walk(v, depth + 1);
      }
    });
  };
  
  walk(data);
  
  const stats = {
    totalGraphQLResponses: 1,
    tweetNodesFound: tweetNodeCount,
    tweetsWithVisibility: tweetWithVisCount,
    nullResponses: nullCount,
    finalTweetCount: tweets.length,
  };
  
  if (debug) {
    console.error(
      `[DEBUG] Extract: ${tweetWithVisCount} TweetWithVisibilityResults, ` +
      `${tweetNodeCount} Tweet nodes, ${tweets.length} complete tweets, ` +
      `${nullCount} null responses`
    );
  }
  
  return { tweets, stats };
}

function parseTwitterDate(dateStr: string): Date | undefined {
  if (!dateStr) return undefined;
  
  try {
    // Twitter format: "Fri Apr 10 19:17:26 +0000 2026"
    return new Date(dateStr);
  } catch {
    return undefined;
  }
}

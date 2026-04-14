export interface Tweet {
  id: string;
  text: string;
  author: string;
  author_id?: string;
  lang: string;
  likes: number;
  retweets: number;
  replies: number;
  time: string;
  url: string;
  created_at?: Date;
  is_retweet?: boolean;
  quoted_tweet?: Tweet | null;
  reply_to?: Tweet | null;
}

export interface Config {
  source: string;
  mode: 'timeline' | 'following' | 'search' | 'user' | 'list' | 'bookmarks';
  query: string;
  limit: number;
  lang: string | null;
  cdpUrl: string;
  json: boolean;
  card: boolean;
  debug: boolean;
  browser: string | null;
  retryCount: number;
  maxScrolls: number;
  scrollDelay: number;
}

export interface TweetStats {
  totalGraphQLResponses: number;
  tweetNodesFound: number;
  tweetsWithVisibility: number;
  finalTweetCount: number;
  languageFilterApplied: string | null;
  filteredCount: number;
}

import { parseArgs } from './cli';
import { connect, cleanup } from './browser';
import { installReadOnlyGuards, autoScroll } from './guards';
import { extractTweetsFromGraphQL } from './extract';
import { formatJSON, formatTUI, formatStats } from './format';
import { Tweet, Config } from './types';

async function run(): Promise<void> {
  const config = parseArgs();
  
  try {
    const { browser, page } = await connect(config.cdpUrl, config.debug, config.browser);
    
    try {
      await installReadOnlyGuards(page);
      
      // Intercept XHR responses
      const captured: any[] = [];
      const urls = new Set<string>();
      let graphqlCount = 0;
      let nonJsonCount = 0;
      
      page.on('response', async (response) => {
        const contentType = response.headers()['content-type'] || '';
        
        // Only capture JSON responses
        if (!contentType.includes('application/json')) {
          nonJsonCount++;
          return;
        }
        
        const url = response.url();
        if (!urls.has(url)) {
          urls.add(url);
          if (config.debug) {
            console.error(`[DEBUG] XHR: ${url.substring(0, 120)}`);
          }
        }
        
        try {
          const json = await response.json();
          captured.push(json);
          
          // Count GraphQL responses
          if (url.includes('/i/api') || url.includes('graphql')) {
            graphqlCount++;
            if (config.debug) {
              console.error(`[DEBUG] GraphQL response captured: ${url.substring(0, 80)}`);
            }
          }
        } catch (e) {
          // Skip non-JSON-parseable content
          if (config.debug) {
            console.error(`[DEBUG] Failed to parse JSON response: ${url.substring(0, 80)}`);
          }
        }
      });
      
      // Navigate to target URL
      const targetUrls: Record<string, string> = {
        timeline: 'https://x.com/home',
        search: `https://x.com/search?q=${encodeURIComponent(config.query)}&f=live`,
        user: `https://x.com/${config.query.replace('@', '')}`,
        following: 'https://x.com/following',
        list: `https://x.com/i/lists/${config.query.split('/').pop()}`,
        bookmarks: 'https://x.com/i/bookmarks',
      };
      
      const gotoUrl = targetUrls[config.mode] || targetUrls.timeline;
      if (config.debug) {
        console.error(`[DEBUG] Navigating to: ${gotoUrl}`);
      }
      
      await page.goto(gotoUrl, { 
        waitUntil: 'networkidle2', 
        timeout: 30000 
      });
      
      if (config.debug) {
        console.error('[DEBUG] Page loaded');
        
        const pageTitle = await page.title();
        const tweetElements = await page.evaluate(
          'document.querySelectorAll(\'[data-testid="tweet"]\').length'
        ) as number;
        console.error(`[DEBUG] Page title: ${pageTitle}`);
        console.error(`[DEBUG] Tweet elements in DOM: ${tweetElements}`);
      }
      
      // Auto-scroll to load more content
      await autoScroll(page, config.maxScrolls, config.scrollDelay, config.debug);
      if (config.debug) {
        console.error('[DEBUG] Scrolling complete');
      }
      
      // Wait for any remaining content to load
      await new Promise(r => setTimeout(r, 2000));
      
      // Extract tweets from all captured responses
      let tweets: Tweet[] = [];
      let totalStats: any = {
        totalGraphQLResponses: graphqlCount,
        tweetNodesFound: 0,
        tweetsWithVisibility: 0,
        nullResponses: 0,
        finalTweetCount: 0,
        languageFilterApplied: config.lang,
        filteredCount: 0,
      };
      
      for (const data of captured) {
        if (!data) continue;
        const { tweets: extracted, stats } = extractTweetsFromGraphQL(data, config.debug);
        tweets.push(...extracted);
        
        totalStats.tweetNodesFound += stats.tweetNodesFound;
        totalStats.tweetsWithVisibility += stats.tweetsWithVisibility;
        totalStats.nullResponses += (stats as any).nullResponses || 0;
      }
      
      // Remove duplicates
      const uniqueTweetsMap = new Map<string, Tweet>();
      tweets.forEach(t => {
        if (!uniqueTweetsMap.has(t.id)) {
          uniqueTweetsMap.set(t.id, t);
        }
      });
      tweets = Array.from(uniqueTweetsMap.values());
      totalStats.finalTweetCount = tweets.length;
      
      // Language filter
      if (config.lang) {
        const before = tweets.length;
        tweets = tweets.filter(t => t.lang === config.lang);
        totalStats.filteredCount = before - tweets.length;
        if (config.debug) {
          console.error(`[DEBUG] Lang filter '${config.lang}': ${before} → ${tweets.length}`);
        }
      }
      
      // Sort by recency (newest first)
      tweets.sort((a, b) => {
        const dateA = a.created_at?.getTime() || 0;
        const dateB = b.created_at?.getTime() || 0;
        return dateB - dateA;
      });
      
      // Apply limit
      const result = tweets.slice(0, config.limit);
      
      // Output
      if (config.json) {
        process.stdout.write(formatJSON(result, config, totalStats));
      } else {
        process.stdout.write(formatTUI(result, config));
        if (config.debug) {
          process.stdout.write(formatStats(totalStats));
        }
      }
      
    } finally {
      await cleanup(browser, page);
    }
    
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${errorMessage}`);
    
    // Provide helpful troubleshooting info
    if (errorMessage.includes('CDP') || errorMessage.includes('connect')) {
      console.error('\nTroubleshooting:');
      console.error('1. Make sure Chrome is running with CDP enabled');
      console.error('2. Try: google-chrome --remote-debugging-port=9222');
      console.error('3. Then run with: --cdp-url http://localhost:9222');
    }
    
    if (errorMessage.includes('browser') || errorMessage.includes('profile')) {
      console.error('\nTroubleshooting:');
      console.error('1. Make sure you\'re logged into Twitter in your browser');
      console.error('2. Clear the debug profile: rm -rf ~/.config/google-chrome-debug');
      console.error('3. Try specifying a browser explicitly: --browser chrome');
    }
    
    process.exit(1);
  }
}

run().catch((e: Error) => {
  console.error(`Fatal error: ${e.message}`);
  process.exit(1);
});

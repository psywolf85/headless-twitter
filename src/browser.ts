import puppeteer, { Browser, Page } from 'puppeteer-core';
import { execSync, spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { detectBrowser, ensureDebugProfile, BrowserInfo } from './platform';

function isCdpReachable(url: string, timeoutMs: number = 2000): boolean {
  try {
    execSync(`curl -s --max-time ${timeoutMs / 1000} "${url}/json/version"`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function killBrowserProcesses(info: BrowserInfo): void {
  for (const name of info.killNames) {
    try {
      execSync(`killall -9 "${name}" 2>/dev/null`, { stdio: 'ignore' });
    } catch {
      // Process not running
    }
  }
}

function waitForCdp(url: string, maxAttempts: number = 30, delayMs: number = 500): Promise<void> {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    
    const check = () => {
      attempts++;
      if (isCdpReachable(url)) {
        resolve();
        return;
      }
      
      if (attempts >= maxAttempts) {
        reject(new Error(`CDP not responding after ${maxAttempts * delayMs}ms`));
        return;
      }
      
      setTimeout(check, delayMs);
    };
    
    check();
  });
}

export async function connect(
  cdpUrl: string,
  debug: boolean,
  browserName?: string | null
): Promise<{ browser: Browser; page: Page }> {
  const port = new URL(cdpUrl).port || '9222';
  const binaryOverride = process.env.BROWSER_PATH || null;
  
  // Check if CDP is already reachable
  if (isCdpReachable(cdpUrl, 1000)) {
    if (debug) console.error('[DEBUG] CDP already reachable');
    return connectToExisting(cdpUrl, debug);
  }
  
  // Need to launch browser
  const info = detectBrowser(browserName, binaryOverride);
  
  if (!info) {
    const searched = browserName ? `'${browserName}'` : 'chrome, chromium, brave, edge';
    console.error('Error: No supported browser found (searched: ' + searched + ')');
    console.error('Override with BROWSER_PATH env var or --browser <chrome|chromium|brave|edge>');
    process.exit(1);
  }
  
  if (debug) console.error('[DEBUG] Using browser: ' + info.binary);
  if (!ensureDebugProfile(info)) process.exit(1);
  
  // Kill any existing browser processes
  killBrowserProcesses(info);
  
  // Remove stale locks
  try {
    fs.unlinkSync(path.join(info.debugDir, 'SingletonLock'));
  } catch {
    // No lock file or already cleaned
  }
  
  try {
    fs.unlinkSync(path.join(info.debugDir, 'SingletonCookie'));
  } catch {
    // No lock file or already cleaned
  }
  
  console.error('Launching browser with CDP on port ' + port + '...');
  
  const child = spawn(info.binary, [
    '--remote-debugging-port=' + port,
    '--remote-allow-origins=*',
    '--user-data-dir=' + info.debugDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-infobars',
  ], { 
    stdio: 'ignore', 
    detached: true,
    shell: false
  });
  
  child.unref();
  
  // Wait for CDP to become available
  try {
    await waitForCdp(cdpUrl, 30, 500);
    if (debug) console.error('[DEBUG] Browser CDP ready');
  } catch (err) {
    console.error('Error: Browser launched but CDP not responding after 15s');
    console.error('Error details:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
  
  return connectToExisting(cdpUrl, debug);
}

async function connectToExisting(cdpUrl: string, debug: boolean): Promise<{ browser: Browser; page: Page }> {
  if (debug) console.error('[DEBUG] Connecting via CDP: ' + cdpUrl);
  
  const browser = await puppeteer.connect({ browserURL: cdpUrl });
  const page = await browser.newPage();
  
  // Set reasonable timeout for page operations
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(30000);
  
  if (debug) console.error('[DEBUG] Connected to browser, opened new tab');
  
  return { browser, page };
}

export async function cleanup(browser: Browser, page: Page): Promise<void> {
  try {
    await page.close();
  } catch {
    // Page already closed
  }
  
  try {
    browser.disconnect();
  } catch {
    // Browser already disconnected
  }
}

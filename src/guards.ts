import { Page } from 'puppeteer-core';

export async function installReadOnlyGuards(page: Page): Promise<void> {
  // Layer 1: Block all non-GET requests at network level
  await page.setRequestInterception(true);
  
  page.on('request', (request) => {
    const method = request.method().toUpperCase();
    
    // Block mutation requests
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      if (request.url().includes('/i/api')) {
        console.error('[BLOCKED] Mutation request blocked:', method, request.url().substring(0, 100));
      }
      request.abort('blockedbyclient');
      return;
    }
    
    request.continue();
  });
  
  // Layer 2: Freeze interactive elements via JS injection
  await page.evaluateOnNewDocument(() => {
    // Block event handlers that could trigger mutations
    const BLOCKED_EVENTS = [
      'click', 'submit', 'input', 'change', 
      'keydown', 'keypress', 'keyup', 
      'dblclick', 'contextmenu', 'mousedown', 'mouseup'
    ];
    
    const originalAddEventListener = EventTarget.prototype.addEventListener;
    const originalRemoveEventListener = EventTarget.prototype.removeEventListener;
    
    EventTarget.prototype.addEventListener = function(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) {
      if (BLOCKED_EVENTS.includes(type.toLowerCase())) {
        // Silent fail - block the event
        return;
      }
      return originalAddEventListener.call(this, type, listener, options);
    };
    
    EventTarget.prototype.removeEventListener = function(
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) {
      if (BLOCKED_EVENTS.includes(type.toLowerCase())) {
        return;
      }
      return originalRemoveEventListener.call(this, type, listener, options);
    };
    
    // Block form submissions
    (HTMLFormElement.prototype as any).submit = function() {
      console.warn('[BLOCKED] Form submission prevented');
    };
    
    (HTMLFormElement.prototype as any).requestSubmit = function(submitter?: HTMLElement) {
      console.warn('[BLOCKED] Form requestSubmit prevented');
    };
    
    // Block contenteditable changes
    const originalSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name: string, value: string) {
      if (name === 'contenteditable') {
        console.warn('[BLOCKED] contenteditable attribute change prevented');
        return;
      }
      return originalSetAttribute.call(this, name, value);
    };
    
    // Prevent wheel events from scrolling if they could trigger mutations
    window.addEventListener('wheel', (e: WheelEvent) => {
      // Allow normal scrolling but block if it's trying to trigger load more
      if (e.deltaY !== 0) {
        // Normal scroll is allowed
      }
    }, { passive: true });
  });
  
  // Layer 3: Disable browser's built-in context menu for interactions
  await page.evaluate(() => {
    document.addEventListener('contextmenu', (e: Event) => e.preventDefault());
  });
}

export async function autoScroll(
  page: Page, 
  maxScrolls: number = 3, 
  delayMs: number = 1500,
  debug: boolean = false
): Promise<void> {
  if (debug) console.error('[DEBUG] Starting auto-scroll');
  
  let previousHeight = 0;
  let scrollCount = 0;
  
  for (let i = 0; i < maxScrolls; i++) {
    // Get current scroll height
    const currentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    
    if (debug) {
      console.error(`[DEBUG] Scroll ${i + 1}/${maxScrolls}: Height = ${currentHeight}px`);
    }
    
    // Scroll down
    await page.evaluate(() => {
      window.scrollBy(0, window.innerHeight * 1.5);
    });
    
    // Wait for content to load
    await new Promise(r => setTimeout(r, delayMs));
    
    // Check if height changed (content loaded)
    const newHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    
    if (newHeight === previousHeight && scrollCount > 0) {
      // No new content loaded, stop scrolling
      if (debug) {
        console.error('[DEBUG] No new content loaded, stopping scroll');
      }
      break;
    }
    
    previousHeight = newHeight;
    scrollCount++;
  }
  
  if (debug) {
    console.error(`[DEBUG] Auto-scroll complete: ${scrollCount} scrolls performed`);
  }
}

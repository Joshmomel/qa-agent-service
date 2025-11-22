import { chromium, Browser } from 'playwright';
import type { PageAnalysis } from '../types';
import { extractPageElements, getSimplifiedDOM } from '../utils/page-analyzer';

class BrowserService {
  private browser: Browser | null = null;

  /**
   * Initialize browser instance
   */
  async init(): Promise<void> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless: true,
      });
    }
  }

  /**
   * Extract semantic regions from page
   */
  private async extractRegions(page: any) {
    return await page.evaluate(`
      (() => {
        const doc = document;

        const regions = {
          header: doc.querySelector('header, [role="banner"]'),
          nav: doc.querySelector('nav, [role="navigation"]'),
          main: doc.querySelector('main, [role="main"]'),
          footer: doc.querySelector('footer, [role="contentinfo"]'),
          forms: doc.querySelectorAll('form'),
          modals: doc.querySelectorAll('[role="dialog"], .modal, [aria-modal="true"]'),
        };

        return {
          hasHeader: !!regions.header,
          hasNav: !!regions.nav,
          hasMain: !!regions.main,
          hasFooter: !!regions.footer,
          formCount: regions.forms.length,
          modalCount: regions.modals.length,
          headerText: regions.header ? regions.header.textContent.trim().slice(0, 200) : '',
          navText: regions.nav ? regions.nav.textContent.trim().slice(0, 200) : '',
        };
      })()
    `);
  }

  /**
   * Analyze a webpage and extract information
   */
  async analyzePage(url: string): Promise<PageAnalysis> {
    await this.init();

    const page = await this.browser!.newPage();

    try {
      // Navigate to page
      // Use 'load' instead of 'networkidle' to avoid timeout on sites with persistent requests
      await page.goto(url, {
        waitUntil: 'load',
        timeout: 60000,
      });

      // Wait a bit for dynamic content to load
      await page.waitForTimeout(2000);

      // Get page title
      const title = await page.title();

      // Extract interactive elements
      const elements = await extractPageElements(page);

      // Get simplified DOM structure
      const domStructure = await getSimplifiedDOM(page);

      // Get complete HTML for AI context
      const html = await page.content();

      // Extract semantic regions
      const regions = await this.extractRegions(page);

      // Take screenshot
      const screenshot = await page.screenshot({
        fullPage: false, // Just viewport
        type: 'png',
      });

      return {
        url,
        title,
        elements,
        screenshot,
        domStructure,
        html,  // Complete page HTML for better accuracy
        regions,  // Semantic regions for context
        timestamp: new Date(),
      };
    } catch (error) {
      throw new Error(`Failed to analyze page: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      await page.close();
    }
  }

  /**
   * Take a screenshot of a specific element
   */
  async captureElement(url: string, selector: string): Promise<Buffer> {
    await this.init();
    const page = await this.browser!.newPage();

    try {
      await page.goto(url, { waitUntil: 'networkidle' });
      const element = await page.$(selector);

      if (!element) {
        throw new Error(`Element with selector "${selector}" not found`);
      }

      const screenshot = await element.screenshot({ type: 'png' });
      return screenshot;
    } finally {
      await page.close();
    }
  }

  /**
   * Close browser instance
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

// Export singleton instance
export const browserService = new BrowserService();

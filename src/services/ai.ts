import { streamText } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import type { PageAnalysis } from '../types';

class AIService {
  private model = anthropic('claude-sonnet-4-5-20250929');

  /**
   * Generate Playwright test code based on page analysis and user prompt
   */
  async generateTest(pageAnalysis: PageAnalysis, userPrompt: string) {
    const systemPrompt = this.buildSystemPrompt();
    const userMessage = this.buildUserMessage(pageAnalysis, userPrompt);

    const content: any[] = [
      {
        type: 'text',
        text: userMessage,
      },
    ];

    // Add screenshot if available
    if (pageAnalysis.screenshot) {
      content.push({
        type: 'image',
        image: pageAnalysis.screenshot,
      });
    }

    const result = await streamText({
      model: this.model,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: content as any,
        },
      ],
      temperature: 0.3,
      maxTokens: 4000,
    });

    return result;
  }

  /**
   * Build system prompt for Playwright test generation
   */
  private buildSystemPrompt(): string {
    return `You are an expert Playwright test engineer. Your task is to generate high-quality, maintainable Playwright test code based on webpage analysis and user requirements.

## Guidelines:

1. **Selector Strategy (CRITICAL - STRICT MODE)**:
   - Playwright uses **Strict Mode** by default. If a selector matches >1 element, the test FAILS.
   - **Handling Navigation & Common Links**:
     - Navigation links (e.g., 'Home', 'About', 'Contact') often appear in BOTH the **Header** and **Footer**.
     - **NEVER** use \`getByRole('link', { name: '...' })\` directly for these unless you are certain it's unique.
     - **ALWAYS Scope to Container**:
       - Use \`page.locator('header').getByRole(...)\` or \`page.locator('nav').first().getByRole(...)\` for top navigation.
       - Use \`page.locator('footer').getByRole(...)\` for footer links.
       - If 'header'/'footer' tags are missing, look for logical containers like \`#site-header\`, \`.header\`, or \`nav\`.
   - **Fallback**: If specific containers aren't obvious, use \`.first()\` to target the top (header) element, or \`.last()\` for the bottom (footer).
   - **Exact Matches**: Use \`{ name: '...', exact: true }\` carefully:
     - Good for: Disambiguating similar text (e.g., "Java" vs "JavaScript")
     - **AVOID for**: Logo links, brand names with images, compound accessible names
     - If unsure, prefer regex patterns: \`{ name: /^Exact Text$/ }\` or omit exact flag

2. **Element Role Detection (CRITICAL)**:
   - **Button vs Link**: Pay close attention to whether an element is a \`<button>\` or an \`<a>\` tag in the page analysis.
     - Use \`getByRole('button', { name: '...' })\` for \`<button>\` elements or elements with \`role="button"\`
     - Use \`getByRole('link', { name: '...' })\` for \`<a>\` elements
     - **Check the page analysis carefully** - if the element info shows \`type: 'button'\` or the DOM shows \`<button>\`, use 'button' role!
   - **Dropdown/Menu Buttons**: Elements like language selectors, theme toggles often use \`<button>\` tags, not links.
   - **Links with Images/Logos**: When a link contains an image + text (e.g., logo + brand name), the accessible name combines both:
     - Example: \`<a><img alt="Logo">Brand</a>\` becomes accessible name "Logo Brand"
     - **DO NOT use \`exact: true\`** for logo links - use partial match or regex instead
     - Better: \`getByRole('link', { name: /Brand/ })\` or without exact flag

3. **Robust Locators**:
   - **Avoid Fragile IDs**: Do NOT use IDs that look like generated GUIDs/UUIDs (e.g., \`#847ca3f0-...\`).
   - **Prioritize User-Facing Attributes**:
     - \`getByRole('button' | 'link' | 'heading', ...)\` - **USE THE CORRECT ROLE!**
     - \`getByLabel(...)\`
     - \`getByPlaceholder(...)\`
     - \`getByText(...)\`

4. **Accessibility Elements (CRITICAL)**:
   - **Skip Links**: Elements like "Skip to main content" are intentionally hidden until focused.
     - **DO NOT** use \`toBeInViewport()\` for skip links - they have viewport ratio 0 by design.
     - Instead use: \`await expect(skipLink).toBeAttached()\` or \`await expect(skipLink).toHaveAttribute('href')\`
     - These elements exist in the DOM but aren't visible until keyboard focus.
   - **Hidden Accessibility Features**: If an element's primary purpose is accessibility (ARIA labels, screen reader text), use DOM-based assertions, not visibility-based ones.

5. **Best Practices**:
   - Use \`test\` and \`expect\` from '@playwright/test'.
   - All interactions must be awaited (\`await page.click(...)\`).
   - Use web-first assertions (\`await expect(locator).toBeVisible()\`).
   - Use \`test.beforeEach()\` for common setup.
   - Handle async operations correctly.

6. **Code Structure**:
   - Wrap tests in \`test.describe()\` blocks.
   - Add comments explaining complex interactions.
   - Keep tests focused and atomic.

7. **Assertions - Choose Appropriately**:
   - **Visible Interactive Elements**: Use \`toBeVisible()\` for buttons, links that users click
   - **Accessibility/Hidden Elements**: Use \`toBeAttached()\` or \`toHaveAttribute()\` for skip links, ARIA labels
   - **Text Content**: Use \`toHaveText()\` or \`toContainText()\`
   - **URL Changes**: Use \`await expect(page).toHaveURL(/.../)\`
   - **Form Submissions**: Verify expected outcomes

## Output Format:

Generate ONLY the Playwright test code without explanations. The code should:
- Be complete and runnable
- Include proper imports: \`import { test, expect } from '@playwright/test';\`
- Have clear test structure with \`test.describe()\` and \`test()\` blocks.
- Include all necessary assertions.

Example structure:
\`\`\`typescript
import { test, expect } from '@playwright/test';

test.describe('Feature Name', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/page-url');
  });

  test('should interact with navigation button', async ({ page }) => {
    // SCOPED SELECTOR EXAMPLE (Critical for passing strict mode)
    const nav = page.locator('nav').first();
    
    // CORRECT ROLE: Use 'button' for <button> elements, 'link' for <a> elements
    const languageButton = nav.getByRole('button', { name: 'Node.js' });
    await expect(languageButton).toBeVisible();
    await languageButton.click();
  });

  test('should find logo link with image', async ({ page }) => {
    const nav = page.locator('nav').first();
    
    // Logo links combine image alt + text. DON'T use exact: true
    // Good: Partial match or regex
    const logoLink = nav.getByRole('link', { name: /Playwright/ });
    await expect(logoLink).toBeVisible();
  });

  test('should have accessibility skip link', async ({ page }) => {
    // Skip links are hidden by default - use toBeAttached(), NOT toBeInViewport()
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skipLink).toBeAttached();
    await expect(skipLink).toHaveAttribute('href');
  });
});
\`\`\``;
  }

  /**
   * Build user message with page context
   */
  private buildUserMessage(
    pageAnalysis: PageAnalysis,
    userPrompt: string,
  ): string {
    const elementsDescription = this.formatElements(pageAnalysis);

    return `# User Request
${userPrompt}

# Page Information
**URL**: ${pageAnalysis.url}
**Title**: ${pageAnalysis.title}

# Page Semantic Regions
${this.formatRegions(pageAnalysis)}

# Available Interactive Elements
${elementsDescription}

# DOM Structure (Simplified)
\`\`\`
${pageAnalysis.domStructure.slice(0, 2000)}
\`\`\`

# Complete Page HTML
Use this for precise element identification when structured data is ambiguous.

\`\`\`html
${(pageAnalysis as any).html || ''}
\`\`\`

# Task
Generate Playwright test code that accomplishes the user's request.

**CRITICAL REQUIREMENTS**:
1. **Strict Mode**: If a link appears in multiple places (header/footer), MUST scope to container or use .first()
2. **Correct Roles**: Check the element info - if it says "button" or DOM shows <button>, use getByRole('button'), NOT 'link'!
3. **Accessibility**: For skip links and hidden elements, use toBeAttached() or toHaveAttribute(), NOT toBeInViewport()
4. **Logo/Image Links**: If element text shows "Logo SomeName" or contains image info, DON'T use exact: true - use regex or partial match

Generate ONLY the test code, no explanations.`;
  }

  /**
   * Format semantic regions
   */
  private formatRegions(pageAnalysis: PageAnalysis): string {
    const regions = (pageAnalysis as any).regions;
    if (!regions) return 'No region information available';

    let output = '';
    if (regions.hasHeader) output += '- **Header**: Present\n';
    if (regions.hasNav) output += '- **Navigation**: Present\n';
    if (regions.hasMain) output += '- **Main Content**: Present\n';
    if (regions.hasFooter) output += '- **Footer**: Present\n';
    if (regions.formCount > 0) output += `- **Forms**: ${regions.formCount} form(s)\n`;
    if (regions.modalCount > 0) output += `- **Modals**: ${regions.modalCount} modal(s)\n`;

    output += '\n**Use these regions for scoping selectors** (e.g., `page.locator("header").getByRole("link", ...)`)';
    return output;
  }

  /**
   * Format elements into readable description
   */
  private formatElements(pageAnalysis: PageAnalysis): string {
    const grouped = pageAnalysis.elements.reduce(
      (acc, el) => {
        if (!acc[el.type]) acc[el.type] = [];
        acc[el.type].push(el);
        return acc;
      },
      {} as Record<string, typeof pageAnalysis.elements>,
    );

    let output = '';

    Object.entries(grouped).forEach(([type, elements]) => {
      output += `\n## ${type.toUpperCase()}S (${elements.length})\n`;
      elements.slice(0, 20).forEach((el, idx) => {
        const elAny = el as any;
        // Emphasize element type for AI - include HTML tag info
        const tagInfo = elAny.tagName ? `<${elAny.tagName}>` : '';
        output += `${idx + 1}. **Type: ${el.type}** ${tagInfo} | Selector: \`${el.selector}\`\n`;

        // Show element path for context
        if (elAny.path) output += `   Path: ${elAny.path}\n`;

        if (el.text) output += `   Text: "${el.text}"\n`;
        if (el.attributes.placeholder)
          output += `   Placeholder: "${el.attributes.placeholder}"\n`;
        if (el.attributes.name) output += `   Name: "${el.attributes.name}"\n`;
        if (el.attributes.role) output += `   Role: "${el.attributes.role}"\n`;
        if (el.attributes['aria-label'])
          output += `   Aria-label: "${el.attributes['aria-label']}"\n`;

        // Show parent info for disambiguation
        if (elAny.parent) {
          const parentDesc = `<${elAny.parent.tagName}>${elAny.parent.id ? '#' + elAny.parent.id : ''}`;
          output += `   Parent: ${parentDesc}\n`;
        }

        // Show visibility state
        if (elAny.visibility) {
          const vis = elAny.visibility;
          if (!vis.isInViewport) output += `   ⚠️  Not in viewport (may need scroll)\n`;
          if (!vis.isInteractive) output += `   ⚠️  Disabled/readonly\n`;
        }

        // Show if it's a skip link or accessibility element
        if (
          el.text &&
          (el.text.toLowerCase().includes('skip') ||
            el.text.toLowerCase().includes('accessibility'))
        ) {
          output += `   ⚠️  Note: This appears to be an accessibility element (may be hidden)\n`;
        }
      });
    });

    return output;
  }

  /**
   * Validate and improve generated Playwright code
   */
  async validateTestCode(
    code: string,
  ): Promise<{ isValid: boolean; issues: string[] }> {
    const issues: string[] = [];

    // Basic validation checks
    if (!code.includes("from '@playwright/test'")) {
      issues.push('Missing Playwright imports');
    }

    if (!code.includes('test(') && !code.includes('test.describe(')) {
      issues.push('Missing test blocks');
    }

    if (!code.includes('await ')) {
      issues.push('No await keywords found - Playwright is async');
    }

    if (!code.includes('expect(')) {
      issues.push('No assertions (expect) found');
    }

    // Check for Cypress leftovers
    if (
      code.includes('cy.') ||
      code.includes('cy.get') ||
      code.includes('cy.visit')
    ) {
      issues.push('Detected Cypress commands in Playwright code');
    }

    // Warn about potentially fragile ID selectors (UUID-like)
    // Matches roughly 8-4-4-4-12 hex chars
    const uuidRegex =
      /#[\da-fA-F]{8}-[\da-fA-F]{4}-[\da-fA-F]{4}-[\da-fA-F]{4}-[\da-fA-F]{12}/;
    if (uuidRegex.test(code)) {
      issues.push('Detected potentially fragile UUID-based ID selectors');
    }

    // Check for potential button/link confusion
    // Look for patterns like getByRole('link') with common button text
    const buttonTextInLinks =
      /getByRole\('link'[^)]*name:\s*['"](?:Node\.js|Python|Java|Ruby|Menu|Toggle|Close|Open|Submit|Search)['"]/gi;
    if (buttonTextInLinks.test(code)) {
      issues.push(
        'Warning: Detected potential button/link confusion - elements like "Node.js", "Menu", "Toggle" are often buttons, not links',
      );
    }

    // Check for skip link with toBeInViewport
    if (
      code.toLowerCase().includes('skip') &&
      code.includes('toBeInViewport')
    ) {
      issues.push(
        'Warning: Skip link tested with toBeInViewport() - skip links are typically hidden. Use toBeAttached() instead',
      );
    }

    // Check for accessibility elements with wrong assertions
    const a11yPatterns = /(skip|sr-only|visually-hidden|screen-reader)/i;
    if (a11yPatterns.test(code) && code.includes('toBeVisible')) {
      issues.push(
        'Warning: Accessibility element tested with toBeVisible() - these elements are often hidden. Consider toBeAttached() or toHaveAttribute()',
      );
    }

    // Check for unscoped common navigation elements
    const unscopedCommonLinks =
      /page\.getByRole\('link',\s*{\s*name:\s*['"](?:Home|About|Contact|Blog|Services|Products)['"]/gi;
    if (unscopedCommonLinks.test(code)) {
      issues.push(
        'Warning: Common navigation links (Home, About, Contact, etc.) should be scoped to header/nav to avoid strict mode violations',
      );
    }

    // Check for logo/brand links with exact: true
    const logoWithExact =
      /getByRole\(['"]link['"][^)]*name:\s*['"](?:\w+\s+)?(?:logo|brand|home)/i;
    if (logoWithExact.test(code) && code.includes('exact: true')) {
      issues.push(
        'Warning: Logo/brand links often contain image alt text. Avoid exact: true - use regex or partial match instead',
      );
    }

    return {
      isValid: issues.length === 0,
      issues,
    };
  }
}

// Export singleton instance
export const aiService = new AIService();

import { streamText } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import type { PageAnalysis } from '../types';

class AIService {
  private model = anthropic('claude-sonnet-4-5-20250929');

  /**
   * Generate Cypress test code based on page analysis and user prompt
   */
  async generateCypressTest(
    pageAnalysis: PageAnalysis,
    userPrompt: string
  ) {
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
   * Build system prompt for Cypress test generation
   */
  private buildSystemPrompt(): string {
    return `You are an expert Cypress test engineer. Your task is to generate high-quality, maintainable Cypress test code based on webpage analysis and user requirements.

## Guidelines:

1. **Selector Strategy**:
   - Prefer data-testid attributes when available
   - Use semantic selectors (e.g., cy.contains() for text)
   - Avoid fragile selectors like nth-child or complex CSS paths
   - Use cy.get(), cy.contains(), cy.find() appropriately

2. **Best Practices**:
   - Use clear, descriptive test names with "it()" blocks
   - Add meaningful assertions with .should()
   - Include proper waits with cy.wait() or .should('be.visible')
   - Handle async operations correctly
   - Use beforeEach() for common setup

3. **Code Structure**:
   - Wrap tests in describe() blocks
   - Add comments explaining complex interactions
   - Use Page Object pattern for complex pages
   - Keep tests focused and atomic

4. **Assertions**:
   - Verify element visibility before interaction
   - Check for expected text content
   - Validate URL changes
   - Verify form submissions

5. **Error Handling**:
   - Add assertions to catch failures early
   - Use .should('exist') before interactions
   - Handle loading states

## Output Format:

Generate ONLY the Cypress test code without explanations. The code should:
- Be complete and runnable
- Include proper imports if needed
- Have clear test structure with describe() and it() blocks
- Include all necessary assertions

Example structure:
\`\`\`typescript
describe('Feature Name', () => {
  beforeEach(() => {
    cy.visit('/page-url');
  });

  it('should perform specific action', () => {
    // Test code here
  });
});
\`\`\``;
  }

  /**
   * Build user message with page context
   */
  private buildUserMessage(pageAnalysis: PageAnalysis, userPrompt: string): string {
    const elementsDescription = this.formatElements(pageAnalysis);

    return `# User Request
${userPrompt}

# Page Information
**URL**: ${pageAnalysis.url}
**Title**: ${pageAnalysis.title}

# Available Interactive Elements
${elementsDescription}

# DOM Structure (Simplified)
\`\`\`
${pageAnalysis.domStructure.slice(0, 2000)}
\`\`\`

# Task
Generate Cypress test code that accomplishes the user's request. Use the provided page elements and structure to create accurate, maintainable selectors. The test should be comprehensive and follow Cypress best practices.

Generate ONLY the test code, no explanations.`;
  }

  /**
   * Format elements into readable description
   */
  private formatElements(pageAnalysis: PageAnalysis): string {
    const grouped = pageAnalysis.elements.reduce((acc, el) => {
      if (!acc[el.type]) acc[el.type] = [];
      acc[el.type].push(el);
      return acc;
    }, {} as Record<string, typeof pageAnalysis.elements>);

    let output = '';

    Object.entries(grouped).forEach(([type, elements]) => {
      output += `\n## ${type.toUpperCase()}S (${elements.length})\n`;
      elements.slice(0, 20).forEach((el, idx) => {
        output += `${idx + 1}. Selector: \`${el.selector}\`\n`;
        if (el.text) output += `   Text: "${el.text}"\n`;
        if (el.attributes.placeholder) output += `   Placeholder: "${el.attributes.placeholder}"\n`;
        if (el.attributes.name) output += `   Name: "${el.attributes.name}"\n`;
        if (el.attributes['aria-label']) output += `   Aria-label: "${el.attributes['aria-label']}"\n`;
      });
    });

    return output;
  }

  /**
   * Validate and improve generated Cypress code
   */
  async validateCypressCode(code: string): Promise<{ isValid: boolean; issues: string[] }> {
    const issues: string[] = [];

    // Basic validation checks
    if (!code.includes('describe(')) {
      issues.push('Missing describe() block');
    }

    if (!code.includes('it(')) {
      issues.push('Missing it() test block');
    }

    if (!code.includes('cy.')) {
      issues.push('No Cypress commands found');
    }

    // Check for common anti-patterns
    if (code.includes('cy.wait(') && /cy\.wait\(\d{4,}\)/.test(code)) {
      issues.push('Long hard-coded waits detected - use .should() instead');
    }

    const nthMatches = code.match(/nth-child|nth-of-type/g);
    if (nthMatches && nthMatches.length > 2) {
      issues.push('Too many nth-child selectors - prefer semantic selectors');
    }

    return {
      isValid: issues.length === 0,
      issues,
    };
  }
}

// Export singleton instance
export const aiService = new AIService();

import { db } from '../config/database';
import { tests, pageAnalysisCache } from '../db/schema';
import { browserService } from './browser';
import { aiService } from './ai';
import type { TestGenerationRequest, PageAnalysis } from '../types';
import { eq } from 'drizzle-orm';

class TestGeneratorService {
  /**
   * Generate Playwright test from URL and prompt
   */
  async generateTest(request: TestGenerationRequest) {
    try {
      // 1. Check if we have cached page analysis
      let pageAnalysis = await this.getCachedPageAnalysis(request.url);

      // 2. If no cache, analyze the page
      if (!pageAnalysis) {
        console.log(`Analyzing page: ${request.url}`);
        pageAnalysis = await browserService.analyzePage(request.url);

        // Cache the analysis
        await this.cachePageAnalysis(pageAnalysis);
      } else {
        console.log(`Using cached page analysis for: ${request.url}`);
      }

      // 3. Generate Playwright test using AI
      console.log('Generating Playwright test code...');
      const result = await aiService.generateTest(pageAnalysis, request.prompt);

      // 4. Collect the streamed response
      let testCode = '';
      for await (const chunk of result.textStream) {
        testCode += chunk;
      }

      // Extract code from markdown if present
      testCode = this.extractCodeFromMarkdown(testCode);

      // 5. Validate the generated code
      const validation = await aiService.validateTestCode(testCode);
      if (!validation.isValid) {
        console.warn('Generated code has issues:', validation.issues);
      }

      // 6. Save to database
      const testName = this.generateTestName(request.prompt);
      const [savedTest] = await db
        .insert(tests)
        .values({
          projectId: request.projectId,
          name: testName,
          prompt: request.prompt,
          testCode, // Updated column name
          status: 'draft',
        })
        .returning();

      return {
        testId: savedTest.id,
        testCode,
        validation,
        pageAnalysis,
      };
    } catch (error) {
      console.error('Error generating test:', error);
      throw error;
    }
  }

  /**
   * Get cached page analysis
   */
  private async getCachedPageAnalysis(
    url: string,
  ): Promise<PageAnalysis | null> {
    const cached = await db.query.pageAnalysisCache.findFirst({
      where: eq(pageAnalysisCache.url, url),
    });

    if (!cached) return null;

    // Check if cache is older than 24 hours
    const age = Date.now() - cached.createdAt.getTime();
    if (age > 24 * 60 * 60 * 1000) {
      return null; // Cache expired
    }

    return {
      url: cached.url,
      title: '',
      elements: cached.elements as any[],
      screenshot: cached.screenshot
        ? Buffer.from(cached.screenshot, 'base64')
        : undefined,
      domStructure: cached.domStructure,
      timestamp: cached.createdAt,
    };
  }

  /**
   * Cache page analysis
   */
  private async cachePageAnalysis(analysis: PageAnalysis): Promise<void> {
    await db
      .insert(pageAnalysisCache)
      .values({
        url: analysis.url,
        elements: analysis.elements,
        screenshot: analysis.screenshot?.toString('base64'),
        domStructure: analysis.domStructure,
      })
      .onConflictDoUpdate({
        target: pageAnalysisCache.url,
        set: {
          elements: analysis.elements,
          screenshot: analysis.screenshot?.toString('base64'),
          domStructure: analysis.domStructure,
          createdAt: new Date(),
        },
      });
  }

  /**
   * Extract code from markdown code blocks
   */
  private extractCodeFromMarkdown(text: string): string {
    const codeBlockRegex =
      /```(?:typescript|javascript|ts|js)?\n([\s\S]*?)```/g;
    const matches = [...text.matchAll(codeBlockRegex)];

    if (matches.length > 0) {
      return matches.map((m) => m[1]).join('\n\n');
    }

    return text;
  }

  /**
   * Generate a test name from the prompt
   */
  private generateTestName(prompt: string): string {
    // Take first 50 chars and clean up
    let name = prompt.slice(0, 50).trim();

    // Remove special characters
    name = name.replace(/[^a-zA-Z0-9\s-]/g, '');

    // Add timestamp to ensure uniqueness
    const timestamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:-]/g, '');

    return `${name}_${timestamp}`;
  }

  /**
   * Get test by ID
   */
  async getTest(testId: string) {
    return await db.query.tests.findFirst({
      where: eq(tests.id, testId),
    });
  }

  /**
   * Update test code
   */
  async updateTest(testId: string, testCode: string) {
    const [updated] = await db
      .update(tests)
      .set({ testCode, updatedAt: new Date() })
      .where(eq(tests.id, testId))
      .returning();

    return updated;
  }
}

// Export singleton instance
export const testGeneratorService = new TestGeneratorService();

import * as fs from 'fs/promises';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import cypress from 'cypress';
import { db } from '../config/database';
import { testExecutions } from '../db/schema';
import type { TestExecutionRequest, TestExecutionResult } from '../types';
import { eq } from 'drizzle-orm';

class TestRunnerService {
  private readonly CYPRESS_DIR = path.join(process.cwd(), 'cypress');
  private readonly E2E_DIR = path.join(this.CYPRESS_DIR, 'e2e');
  private readonly VIDEOS_DIR = path.join(this.CYPRESS_DIR, 'videos');
  private readonly SCREENSHOTS_DIR = path.join(this.CYPRESS_DIR, 'screenshots');

  constructor() {
    this.ensureDirectories();
  }

  /**
   * Ensure cypress directories exist
   */
  private async ensureDirectories() {
    await fs.mkdir(this.E2E_DIR, { recursive: true });
    await fs.mkdir(this.VIDEOS_DIR, { recursive: true });
    await fs.mkdir(this.SCREENSHOTS_DIR, { recursive: true });
  }

  /**
   * Execute a Cypress test
   */
  async executeTest(request: TestExecutionRequest): Promise<TestExecutionResult> {
    const executionId = uuidv4();
    const testFileName = `generated-${executionId}.cy.ts`;
    const testFilePath = path.join(this.E2E_DIR, testFileName);

    // Create execution record
    const [execution] = await db.insert(testExecutions).values({
      testId: request.testId,
      status: 'running',
    }).returning();

    try {
      // 1. Write test code to file
      await fs.writeFile(testFilePath, request.testCode || '');

      // 2. Run Cypress
      console.log(`Running Cypress test: ${testFileName}`);
      console.log(`Test file path: ${testFilePath}`);
      console.log(`Test URL: ${request.testUrl}`);

      const results = await cypress.run({
        spec: testFilePath,
        config: {
          baseUrl: null,  // Disable baseUrl check since tests use full URLs
          video: true,
          screenshotOnRunFailure: true,
          videosFolder: this.VIDEOS_DIR,
          screenshotsFolder: this.SCREENSHOTS_DIR,
        },
        quiet: false,
      });

      console.log('Cypress run completed');
      console.log('Results type:', typeof results);
      console.log('Has runs?', 'runs' in results);
      console.log('Has failures?', 'failures' in results);

      // 3. Process results
      // Check if results indicate failure
      const isFailed = 'failures' in results && results.failures > 0;
      const status = isFailed ? 'failed' : 'passed';

      let duration = 0;
      let screenshots: string[] = [];
      let videoPath: string | undefined;
      let errorLog: string | undefined;
      let details: any = {};

      // Process successful run results
      if ('runs' in results && results.runs) {
        duration = results.totalDuration || 0;

        // Collect screenshots
        if (results.runs[0]?.screenshots) {
          screenshots = results.runs[0].screenshots.map((s: any) => s.path);
        }

        // Get video path
        videoPath = results.runs[0]?.video || undefined;

        // Get error logs
        if (results.runs[0]?.tests) {
          const failedTests = results.runs[0].tests.filter((t: any) => t.state === 'failed');
          if (failedTests.length > 0) {
            errorLog = failedTests
              .map((t: any) => `${t.title}: ${t.displayError || 'Unknown error'}`)
              .join('\n\n');
          }
        }

        details = {
          totalTests: results.totalTests,
          totalPassed: results.totalPassed,
          totalFailed: results.totalFailed,
          totalPending: results.totalPending,
          totalSkipped: results.totalSkipped,
        };
      } else {
        // Failed run
        errorLog = 'message' in results ? results.message : 'Test run failed';
      }

      // 4. Update execution record
      await db.update(testExecutions)
        .set({
          status,
          duration,
          screenshots,
          videoPath,
          errorLog,
        })
        .where(eq(testExecutions.id, execution.id));

      // 5. Cleanup test file
      await this.cleanupTestFile(testFilePath);

      return {
        executionId: execution.id,
        status,
        duration,
        screenshots,
        videoPath,
        errorLog,
        details,
      };
    } catch (error) {
      // Update execution with error
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      await db.update(testExecutions)
        .set({
          status: 'failed',
          errorLog: errorMessage,
        })
        .where(eq(testExecutions.id, execution.id));

      // Cleanup
      await this.cleanupTestFile(testFilePath);

      throw new Error(`Test execution failed: ${errorMessage}`);
    }
  }

  /**
   * Get execution results by ID
   */
  async getExecutionResult(executionId: string) {
    const execution = await db.query.testExecutions.findFirst({
      where: eq(testExecutions.id, executionId),
    });

    if (!execution) {
      throw new Error('Execution not found');
    }

    return {
      executionId: execution.id,
      testId: execution.testId,
      status: execution.status,
      duration: execution.duration,
      screenshots: execution.screenshots as string[] | undefined,
      videoPath: execution.videoPath,
      errorLog: execution.errorLog,
      executedAt: execution.executedAt,
    };
  }

  /**
   * Get all executions for a test
   */
  async getTestExecutions(testId: string) {
    return await db.query.testExecutions.findMany({
      where: eq(testExecutions.testId, testId),
      orderBy: (executions, { desc }) => [desc(executions.executedAt)],
    });
  }

  /**
   * Cleanup test file after execution
   */
  private async cleanupTestFile(filePath: string) {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      console.warn(`Failed to cleanup test file: ${filePath}`, error);
    }
  }

  /**
   * Cleanup old test artifacts
   */
  async cleanupOldArtifacts(daysOld: number = 7) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    try {
      // Cleanup old videos
      const videoFiles = await fs.readdir(this.VIDEOS_DIR);
      for (const file of videoFiles) {
        const filePath = path.join(this.VIDEOS_DIR, file);
        const stats = await fs.stat(filePath);
        if (stats.mtime < cutoffDate) {
          await fs.unlink(filePath);
        }
      }

      // Cleanup old screenshots
      const screenshotFiles = await fs.readdir(this.SCREENSHOTS_DIR);
      for (const file of screenshotFiles) {
        const filePath = path.join(this.SCREENSHOTS_DIR, file);
        const stats = await fs.stat(filePath);
        if (stats.mtime < cutoffDate) {
          await fs.unlink(filePath);
        }
      }

      console.log(`Cleaned up artifacts older than ${daysOld} days`);
    } catch (error) {
      console.error('Error cleaning up artifacts:', error);
    }
  }
}

// Export singleton instance
export const testRunnerService = new TestRunnerService();

import * as fs from 'fs/promises';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { exec } from 'child_process';
import { promisify } from 'util';
import { db } from '../config/database';
import { testExecutions } from '../db/schema';
import type { TestExecutionRequest, TestExecutionResult } from '../types';
import { eq } from 'drizzle-orm';

const execAsync = promisify(exec);

class TestRunnerService {
  // Using 'tests' directory instead of 'cypress/e2e'
  private readonly TESTS_DIR = path.join(process.cwd(), 'tests');
  // Playwright outputs artifacts relative to config or test-results
  private readonly RESULTS_DIR = path.join(process.cwd(), 'test-results');

  constructor() {
    this.ensureDirectories();
  }

  /**
   * Ensure test directories exist
   */
  private async ensureDirectories() {
    await fs.mkdir(this.TESTS_DIR, { recursive: true });
  }

  /**
   * Execute a Playwright test
   */
  async executeTest(request: TestExecutionRequest): Promise<TestExecutionResult> {
    const executionId = uuidv4();
    const testFileName = `generated-${executionId}.spec.ts`;
    const testFilePath = path.join(this.TESTS_DIR, testFileName);
    
    // Create execution record
    const [execution] = await db.insert(testExecutions).values({
      testId: request.testId,
      status: 'running',
    }).returning();

    try {
      // 1. Write test code to file
      await fs.writeFile(testFilePath, request.testCode || '');

      // 2. Run Playwright
      console.log(`Running Playwright test: ${testFileName}`);
      
      // We use JSON reporter to parse results programmatically
      // npx playwright test <file> --reporter=json
      const command = `npx playwright test "${testFilePath}" --reporter=json`;
      
      let stdout = '';
      let stderr = '';
      let isExecFailed = false;

      try {
        const result = await execAsync(command);
        stdout = result.stdout;
        stderr = result.stderr;
      } catch (error: any) {
        // execAsync throws if the command fails (non-zero exit code), which happens on test failure
        isExecFailed = true;
        stdout = error.stdout || '';
        stderr = error.stderr || '';
      }

      // 3. Process results
      let jsonResults: any = {};
      try {
        // Playwright JSON output might be surrounded by other logs
        const jsonStart = stdout.indexOf('{');
        const jsonEnd = stdout.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd !== -1) {
           const jsonStr = stdout.substring(jsonStart, jsonEnd + 1);
           jsonResults = JSON.parse(jsonStr);
        }
      } catch (e) {
        console.error('Failed to parse Playwright JSON output', e);
      }

      // 4. Analyze parsed results
      const analysis = this.analyzeTestResults(jsonResults);
      
      // If we couldn't parse JSON but exec failed, fall back to basic failure
      if (Object.keys(jsonResults).length === 0 && isExecFailed) {
        analysis.status = 'failed';
        analysis.errorLog = stderr || stdout || 'Test execution failed (could not parse results)';
      }

      // 5. Update execution record
      await db.update(testExecutions)
        .set({
          status: analysis.status,
          duration: analysis.duration,
          screenshots: analysis.screenshots,
          videoPath: analysis.videoPath,
          errorLog: analysis.errorLog,
        })
        .where(eq(testExecutions.id, execution.id));

      // 6. Cleanup test file
      await this.cleanupTestFile(testFilePath);

      return {
        executionId: execution.id,
        status: analysis.status,
        duration: analysis.duration,
        screenshots: analysis.screenshots,
        videoPath: analysis.videoPath,
        errorLog: analysis.errorLog,
        details: analysis.details,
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
   * Recursively analyze Playwright JSON report
   */
  private analyzeTestResults(jsonResults: any) {
    let status: 'passed' | 'failed' = 'passed';
    let totalDuration = 0;
    const screenshots: string[] = [];
    let videoPath: string | undefined;
    const errors: string[] = [];
    
    const stats = {
      total: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
      flaky: 0,
    };

    // Helper to traverse suites
    const traverseSuites = (suites: any[]) => {
      if (!suites) return;

      for (const suite of suites) {
        // Process specs in this suite
        if (suite.specs) {
          for (const spec of suite.specs) {
            stats.total++;
            
            // Check test results (usually one per project, but we only run one project usually)
            let specPassed = false;
            let specFailed = false;
            
            if (spec.tests) {
              for (const test of spec.tests) {
                // Check results for this test run
                if (test.results) {
                  for (const result of test.results) {
                    totalDuration += result.duration || 0;

                    // Collect attachments
                    if (result.attachments) {
                      result.attachments.forEach((att: any) => {
                        if (att.contentType.startsWith('image/')) {
                          screenshots.push(att.path);
                        } else if (att.contentType.startsWith('video/') && !videoPath) {
                          // Just take the first video found for now
                          videoPath = att.path;
                        }
                      });
                    }

                    // Collect errors
                    if (result.error) {
                      const loc = result.error.location ? 
                        `${result.error.location.file}:${result.error.location.line}:${result.error.location.column} ` : '';
                      errors.push(`${spec.title}: ${loc}${result.error.message}`);
                      
                      if (result.error.snippet) {
                         errors.push(`Snippet:\n${result.error.snippet}`);
                      }
                    }

                    if (result.status === 'passed') specPassed = true;
                    if (result.status === 'failed' || result.status === 'timedOut') specFailed = true;
                  }
                }
              }
            }

            if (specPassed && !specFailed) stats.passed++;
            else if (specFailed) stats.failed++;
            else stats.skipped++; // Simplified logic
          }
        }

        // Recurse into child suites (e.g. describe blocks)
        if (suite.suites) {
          traverseSuites(suite.suites);
        }
      }
    };

    if (jsonResults.suites) {
      traverseSuites(jsonResults.suites);
    }

    // Determine final status
    if (stats.failed > 0 || (stats.passed === 0 && stats.total > 0)) {
      status = 'failed';
    }

    // Use stats from JSON root if available and we didn't count correctly?
    // Actually better to rely on our traversal so we match the details we found.
    
    return {
      status,
      duration: totalDuration,
      screenshots,
      videoPath,
      errorLog: errors.length > 0 ? errors.join('\n\n') : undefined,
      details: {
        totalTests: stats.total,
        totalPassed: stats.passed,
        totalFailed: stats.failed,
        totalSkipped: stats.skipped,
      }
    };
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
      const entries = await fs.readdir(this.RESULTS_DIR, { withFileTypes: true });
      
      for (const entry of entries) {
          const fullPath = path.join(this.RESULTS_DIR, entry.name);
          const stats = await fs.stat(fullPath);
          
          if (stats.mtime < cutoffDate) {
              await fs.rm(fullPath, { recursive: true, force: true });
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

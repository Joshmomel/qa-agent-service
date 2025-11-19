import { Router, Request, Response } from 'express';
import { testRunnerService } from '../services/test-runner';
import { cypressGeneratorService } from '../services/cypress-generator';
import { z } from 'zod';

const router = Router();

// Validation schemas
const executeTestSchema = z.object({
  testId: z.string().uuid(),
  testUrl: z.string().url('Invalid test URL'),
  testCode: z.string().optional(),
});

/**
 * POST /api/test/execute
 * Execute a Cypress test
 */
router.post('/execute', async (req: Request, res: Response) => {
  try {
    const data = executeTestSchema.parse(req.body);

    // If no testCode provided, fetch from database
    let testCode = data.testCode;
    if (!testCode) {
      const test = await cypressGeneratorService.getTest(data.testId);
      if (!test) {
        return res.status(404).json({ error: 'Test not found' });
      }
      testCode = test.cypressCode;
    }

    const result = await testRunnerService.executeTest({
      testId: data.testId,
      testUrl: data.testUrl,
      testCode,
    });

    return res.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }

    console.error('Error executing test:', error);
    return res.status(500).json({
      error: 'Failed to execute test',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/test/execution/:executionId
 * Get execution result by ID
 */
router.get('/execution/:executionId', async (req: Request, res: Response) => {
  try {
    const { executionId } = req.params;

    const result = await testRunnerService.getExecutionResult(executionId);

    return res.json(result);
  } catch (error) {
    console.error('Error fetching execution result:', error);

    if (error instanceof Error && error.message === 'Execution not found') {
      return res.status(404).json({ error: 'Execution not found' });
    }

    return res.status(500).json({
      error: 'Failed to fetch execution result',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/test/:testId/executions
 * Get all executions for a test
 */
router.get('/:testId/executions', async (req: Request, res: Response) => {
  try {
    const { testId } = req.params;

    const executions = await testRunnerService.getTestExecutions(testId);

    return res.json({ executions });
  } catch (error) {
    console.error('Error fetching test executions:', error);
    return res.status(500).json({
      error: 'Failed to fetch test executions',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/test/cleanup
 * Cleanup old test artifacts
 */
router.post('/cleanup', async (req: Request, res: Response) => {
  try {
    const { daysOld = 7 } = req.body;

    await testRunnerService.cleanupOldArtifacts(daysOld);

    return res.json({ message: `Cleaned up artifacts older than ${daysOld} days` });
  } catch (error) {
    console.error('Error cleaning up artifacts:', error);
    return res.status(500).json({
      error: 'Failed to cleanup artifacts',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

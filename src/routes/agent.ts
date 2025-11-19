import { Router, Request, Response } from 'express';
import { cypressGeneratorService } from '../services/cypress-generator';
import { browserService } from '../services/browser';
import { z } from 'zod';

const router = Router();

// Validation schemas
const analyzePageSchema = z.object({
  url: z.string().url('Invalid URL'),
});

const generateTestSchema = z.object({
  url: z.string().url('Invalid URL'),
  prompt: z.string().min(10, 'Prompt must be at least 10 characters'),
  projectId: z.string().uuid().optional(),
});

/**
 * POST /api/agent/analyze
 * Analyze a webpage and return its structure
 */
router.post('/analyze', async (req: Request, res: Response) => {
  try {
    console.log('Analyzing page:', req.body);
    const { url } = analyzePageSchema.parse(req.body);

    const analysis = await browserService.analyzePage(url);

    // Convert screenshot buffer to base64 for JSON response
    const response = {
      url: analysis.url,
      title: analysis.title,
      elements: analysis.elements,
      screenshot: analysis.screenshot?.toString('base64'),
      domStructure: analysis.domStructure,
      timestamp: analysis.timestamp,
    };

    return res.json(response);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }

    console.error('Error analyzing page:', error);
    return res.status(500).json({
      error: 'Failed to analyze page',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/agent/generate-test
 * Generate Cypress test code from URL and prompt
 */
router.post('/generate-test', async (req: Request, res: Response) => {
  try {
    const data = generateTestSchema.parse(req.body);

    const result = await cypressGeneratorService.generateTest(data);

    return res.json({
      testId: result.testId,
      cypressCode: result.cypressCode,
      validation: result.validation,
      pageInfo: {
        url: result.pageAnalysis.url,
        title: result.pageAnalysis.title,
        elementCount: result.pageAnalysis.elements.length,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }

    console.error('Error generating test:', error);
    return res.status(500).json({
      error: 'Failed to generate test',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/agent/test/:testId
 * Get test by ID
 */
router.get('/test/:testId', async (req: Request, res: Response) => {
  try {
    const { testId } = req.params;

    const test = await cypressGeneratorService.getTest(testId);

    if (!test) {
      return res.status(404).json({ error: 'Test not found' });
    }

    return res.json(test);
  } catch (error) {
    console.error('Error fetching test:', error);
    return res.status(500).json({
      error: 'Failed to fetch test',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PUT /api/agent/test/:testId
 * Update test code
 */
router.put('/test/:testId', async (req: Request, res: Response) => {
  try {
    const { testId } = req.params;
    const { cypressCode } = req.body;

    if (!cypressCode || typeof cypressCode !== 'string') {
      return res.status(400).json({ error: 'cypressCode is required' });
    }

    const updated = await cypressGeneratorService.updateTest(testId, cypressCode);

    return res.json(updated);
  } catch (error) {
    console.error('Error updating test:', error);
    return res.status(500).json({
      error: 'Failed to update test',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { env } from './config/env';
import agentRoutes from './routes/agent';
import testRoutes from './routes/test';
import { browserService } from './services/browser';

const app: Express = express();
const PORT = env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV,
  });
});

// API Routes
app.use('/api/agent', agentRoutes);
app.use('/api/test', testRoutes);

// Root endpoint
app.get('/', (_req: Request, res: Response) => {
  res.json({
    name: 'QA Agent Service',
    version: '1.0.0',
    description: 'AI-powered Cypress test generator',
    endpoints: {
      health: 'GET /health',
      analyzePage: 'POST /api/agent/analyze',
      generateTest: 'POST /api/agent/generate-test',
      getTest: 'GET /api/agent/test/:testId',
      updateTest: 'PUT /api/agent/test/:testId',
      executeTest: 'POST /api/test/execute',
      getExecution: 'GET /api/test/execution/:executionId',
      getTestExecutions: 'GET /api/test/:testId/executions',
      cleanup: 'POST /api/test/cleanup',
    },
  });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} not found`,
  });
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: err.message,
  });
});

// Graceful shutdown
const gracefulShutdown = async () => {
  console.log('\nShutting down gracefully...');

  try {
    // Close browser service
    await browserService.close();
    console.log('Browser service closed');

    // Close server
    server.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });

    // Force shutdown after 10 seconds
    setTimeout(() => {
      console.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Start server
const server = app.listen(PORT, () => {
  console.log(`\n🚀 QA Agent Service running on port ${PORT}`);
  console.log(`   Environment: ${env.NODE_ENV}`);
  console.log(`   Health check: http://localhost:${PORT}/health`);
  console.log(`   API docs: http://localhost:${PORT}/\n`);
});

export default app;

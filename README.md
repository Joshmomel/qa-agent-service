# QA Agent Service

AI-powered service that generates Cypress test code by analyzing web pages.

## Features

- Analyze web pages using Playwright to extract DOM structure and interactive elements
- Generate Cypress test code using Claude Sonnet 4.5
- Execute tests and collect results (screenshots, videos, logs)
- Store tests and executions in PostgreSQL with Drizzle ORM
- Cache page analysis for improved performance

## Tech Stack

- Node.js + TypeScript + Express
- PostgreSQL + Drizzle ORM
- Claude Sonnet 4.5
- Playwright + Cypress

## Prerequisites

- Node.js 18+
- PostgreSQL
- Anthropic API key

## Setup

1. Install dependencies:

```bash
yarn install
npx playwright install chromium
npx cypress install
```

2. Configure environment (`.env`):

```env
DATABASE_URL=postgresql://user:password@localhost:5432/qa_agent_db
ANTHROPIC_API_KEY=your_anthropic_api_key
PORT=3003
```

3. Setup database:

```bash
yarn db:generate
yarn db:migrate
```

4. Start server:

```bash
yarn dev
```

## Docker Support

You can run the entire stack (Application + PostgreSQL) using Docker.

1. Create a `.env` file with your API key:

```env
ANTHROPIC_API_KEY=your_key_here
# Optional: Override DB settings if needed, but docker-compose sets defaults
```

2. Start with Docker Compose:

```bash
docker-compose up --build
```

The service will be available at `http://localhost:3005`.

- Database will be automatically created and migrated.
- Cypress and Playwright dependencies are pre-installed in the container.

## API Endpoints

**Health Check**

```
GET /health
```

**Analyze Page**

```
POST /api/agent/analyze
Body: { "url": "https://example.com" }
```

**Generate Test**

```
POST /api/agent/generate-test
Body: { "url": "https://example.com", "prompt": "Test login form" }
```

**Execute Test**

```
POST /api/test/execute
Body: { "testId": "uuid", "testUrl": "https://example.com" }
```

**Get Results**

```
GET /api/agent/test/:testId
GET /api/test/execution/:executionId
GET /api/test/:testId/executions
```

## Usage Example

Generate and execute a test:

```bash
# Generate test
curl -X POST http://localhost:3003/api/agent/generate-test \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com", "prompt": "Test search functionality"}'

# Execute test (use testId from response)
curl -X POST http://localhost:3003/api/test/execute \
  -H "Content-Type: application/json" \
  -d '{"testId": "your-test-id", "testUrl": "https://example.com"}'
```

## Project Structure

```
src/
├── config/          # Database and app configuration
├── db/              # Schema and migrations
├── routes/          # API routes
├── services/        # Browser, AI, test generation and execution
├── utils/           # Page analyzer and helpers
└── types/           # TypeScript definitions

cypress/
├── e2e/             # Generated tests (temporary)
├── videos/          # Test execution videos
└── screenshots/     # Test screenshots
```

## Database Tables

- **projects**: Website information
- **tests**: Generated Cypress tests
- **test_executions**: Execution results
- **page_analysis_cache**: Cached page analysis (24h TTL)

## License

MIT

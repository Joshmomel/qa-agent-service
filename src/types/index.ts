// Page Analysis Types
export interface PageElement {
  type: 'button' | 'input' | 'link' | 'form' | 'select' | 'textarea' | 'other';
  selector: string;
  text?: string;
  attributes: Record<string, string>;
  position: { x: number; y: number };
}

export interface PageAnalysis {
  url: string;
  title: string;
  elements: PageElement[];
  screenshot?: Buffer;
  domStructure: string;
  timestamp: Date;
}

// Test Generation Types
export interface TestGenerationRequest {
  url: string;
  prompt: string;
  projectId?: string;
}

export interface TestGenerationResponse {
  testId: string;
  cypressCode: string;
  explanation: string;
}

// Test Execution Types
export interface TestExecutionRequest {
  testId: string;
  testCode?: string;
  testUrl: string;
}

export interface TestExecutionResult {
  executionId: string;
  status: 'passed' | 'failed' | 'running';
  duration?: number;
  screenshots?: string[];
  videoPath?: string;
  errorLog?: string;
  details?: any;
}

// Database Entity Types
export interface Project {
  id: string;
  name: string;
  baseUrl: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Test {
  id: string;
  projectId?: string;
  name: string;
  prompt: string;
  cypressCode: string;
  status: 'draft' | 'active' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

export interface TestExecution {
  id: string;
  testId: string;
  status: 'passed' | 'failed' | 'running';
  duration?: number;
  screenshots?: string[];
  videoPath?: string;
  errorLog?: string;
  executedAt: Date;
}

export interface PageAnalysisCache {
  id: string;
  url: string;
  elements: PageElement[];
  screenshot?: string;
  domStructure: string;
  createdAt: Date;
}

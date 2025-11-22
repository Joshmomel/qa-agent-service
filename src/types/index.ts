// Page Analysis Types
export interface PageElement {
  type: 'button' | 'input' | 'link' | 'form' | 'select' | 'textarea' | 'other' | string;
  tagName: string;
  selector: string;
  text?: string;
  attributes: Record<string, string>;
  position: { x: number; y: number };
  path?: string;
  parent?: {
    tagName: string;
    id?: string;
    className?: string;
    role?: string;
  };
  visibility?: {
    isVisible: boolean;
    isInViewport: boolean;
    isInteractive: boolean;
  };
}

export interface PageAnalysis {
  url: string;
  title: string;
  elements: PageElement[];
  screenshot?: Buffer;
  domStructure: string;
  html?: string;  // Complete page HTML for better AI accuracy
  regions?: {
    hasHeader: boolean;
    hasNav: boolean;
    hasMain: boolean;
    hasFooter: boolean;
    formCount: number;
    modalCount: number;
    headerText?: string;
    navText?: string;
  };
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
  testCode: string;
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
  testCode: string;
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

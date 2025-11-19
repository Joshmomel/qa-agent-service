import { pgTable, text, timestamp, uuid, jsonb, integer, varchar } from 'drizzle-orm/pg-core';

// Projects table
export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  baseUrl: text('base_url').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Tests table
export const tests = pgTable('tests', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  prompt: text('prompt').notNull(),
  cypressCode: text('cypress_code').notNull(),
  status: varchar('status', { length: 50 }).notNull().default('draft'), // draft, active, archived
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Test Executions table
export const testExecutions = pgTable('test_executions', {
  id: uuid('id').primaryKey().defaultRandom(),
  testId: uuid('test_id').notNull().references(() => tests.id, { onDelete: 'cascade' }),
  status: varchar('status', { length: 50 }).notNull(), // passed, failed, running
  duration: integer('duration'), // in milliseconds
  screenshots: jsonb('screenshots').$type<string[]>(),
  videoPath: text('video_path'),
  errorLog: text('error_log'),
  executedAt: timestamp('executed_at').defaultNow().notNull(),
});

// Page Analysis Cache table
export const pageAnalysisCache = pgTable('page_analysis_cache', {
  id: uuid('id').primaryKey().defaultRandom(),
  url: text('url').notNull().unique(),
  elements: jsonb('elements').notNull().$type<any[]>(),
  screenshot: text('screenshot'), // base64 encoded
  domStructure: text('dom_structure').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Export types inferred from schema
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

export type Test = typeof tests.$inferSelect;
export type NewTest = typeof tests.$inferInsert;

export type TestExecution = typeof testExecutions.$inferSelect;
export type NewTestExecution = typeof testExecutions.$inferInsert;

export type PageAnalysisCache = typeof pageAnalysisCache.$inferSelect;
export type NewPageAnalysisCache = typeof pageAnalysisCache.$inferInsert;

import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import * as schema from './src/db/schema';
import dotenv from 'dotenv';

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

async function testDatabaseConnection() {
  console.log('🔍 Testing database connection...\n');

  if (!DATABASE_URL) {
    console.error('❌ DATABASE_URL is not set in environment variables');
    process.exit(1);
  }

  console.log('📝 Database URL:', DATABASE_URL.replace(/:[^:@]+@/, ':****@'));

  let client: ReturnType<typeof postgres> | null = null;

  try {
    // Test 1: Basic connection
    console.log('\n1️⃣ Testing basic PostgreSQL connection...');
    client = postgres(DATABASE_URL, {
      max: 1,
      connect_timeout: 10,
    });

    const result = await client`SELECT version()`;
    console.log('✅ Connection successful!');
    console.log('   PostgreSQL version:', result[0].version.split(',')[0]);

    // Test 2: Check database
    console.log('\n2️⃣ Checking database...');
    const dbName = await client`SELECT current_database()`;
    console.log('✅ Connected to database:', dbName[0].current_database);

    // Test 3: Check if tables exist
    console.log('\n3️⃣ Checking tables...');
    const tables = await client`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name
    `;

    if (tables.length === 0) {
      console.log('⚠️  No tables found. You may need to run migrations:');
      console.log('   npm run db:generate');
      console.log('   npm run db:migrate');
    } else {
      console.log('✅ Found tables:');
      tables.forEach((table) => {
        console.log(`   - ${table.table_name}`);
      });
    }

    // Test 4: Test Drizzle ORM
    console.log('\n4️⃣ Testing Drizzle ORM...');
    const db = drizzle(client, { schema });

    // Try to query projects table (will fail if table doesn't exist)
    try {
      const projects = await db.select().from(schema.projects).limit(1);
      console.log('✅ Drizzle ORM is working!');
      console.log(
        `   Projects in database: ${projects.length === 0 ? 'none yet' : projects.length}`,
      );
    } catch (error: any) {
      if (error.message.includes('does not exist')) {
        console.log('⚠️  Tables not created yet. Please run migrations:');
        console.log('   npm run db:generate');
        console.log('   npm run db:migrate');
      } else {
        throw error;
      }
    }

    console.log('\n✅ All database tests passed!\n');
  } catch (error: any) {
    console.error('\n❌ Database test failed:');
    console.error('   Error:', error.message);

    if (error.code === 'ECONNREFUSED') {
      console.error('\n💡 Tips:');
      console.error('   - Make sure PostgreSQL is running');
      console.error('   - Check if the host and port are correct');
      console.error('   - Try: brew services start postgresql (on macOS)');
    } else if (error.code === 'SASL') {
      console.error('\n💡 Tips:');
      console.error('   - Check your username and password');
      console.error('   - Make sure the user has access to the database');
    } else if (
      error.message.includes('database') &&
      error.message.includes('does not exist')
    ) {
      console.error('\n💡 Tips:');
      console.error('   - Create the database first:');
      console.error('   - psql -U postgres -c "CREATE DATABASE qa_agent_db;"');
    }

    process.exit(1);
  } finally {
    if (client) {
      await client.end();
    }
  }
}

testDatabaseConnection();

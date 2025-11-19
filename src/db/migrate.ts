import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { db, client } from '../config/database';

async function main() {
  console.log('Running migrations...');
  try {
    // This will run migrations on the database, skipping the ones already applied
    await migrate(db, { migrationsFolder: './src/db/migrations' });
    console.log('Migrations completed successfully');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    // Don't forget to close the connection, otherwise the script won't exit
    await client.end();
  }
}

main();

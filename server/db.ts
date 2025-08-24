import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

// Configure WebSocket for serverless environments
neonConfig.webSocketConstructor = ws;

// Make connections more resilient
neonConfig.poolQueryViaFetch = true;
neonConfig.fetchConnectionCache = true;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Create connection with retry logic and better error handling
let pool: Pool;
let db: ReturnType<typeof drizzle>;

try {
  pool = new Pool({ 
    connectionString: process.env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });
  
  db = drizzle({ client: pool, schema });
} catch (error) {
  console.error('Failed to initialize database connection:', error);
  throw error;
}

// Database connection verification function
export async function verifyDatabaseConnection(): Promise<void> {
  const maxRetries = 3;
  const retryDelay = 2000; // 2 seconds
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`Verifying database connection (attempt ${attempt}/${maxRetries})...`);
      
      // Test connection with a simple query
      const result = await pool.query('SELECT 1 as test');
      
      if (result.rows && result.rows.length > 0) {
        console.log('✓ Database connection verified successfully');
        return;
      }
      
      throw new Error('Database query returned no results');
    } catch (error) {
      console.error(`Database connection attempt ${attempt} failed:`, error instanceof Error ? error.message : String(error));
      
      if (attempt === maxRetries) {
        throw new Error(`Failed to connect to database after ${maxRetries} attempts. Last error: ${error instanceof Error ? error.message : String(error)}`);
      }
      
      if (attempt < maxRetries) {
        console.log(`Retrying in ${retryDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    }
  }
}

// Graceful database shutdown
export async function closeDatabaseConnection(): Promise<void> {
  try {
    console.log('Closing database connections...');
    await pool.end();
    console.log('✓ Database connections closed successfully');
  } catch (error) {
    console.error('Error closing database connections:', error instanceof Error ? error.message : String(error));
  }
}

export { pool, db };
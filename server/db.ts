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
  const error = new Error(
    "DEPLOYMENT ERROR: DATABASE_URL environment variable is required but not set.\n" +
    "\nDeployment Fix Required:\n" +
    "• Add DATABASE_URL to your deployment secrets/environment variables\n" +
    "• Ensure your database is provisioned and accessible\n" +
    "• Format should be: postgresql://user:password@host:port/database\n" +
    "\nFor Replit Deployments:\n" +
    "1. Go to Secrets tab in deployment settings\n" +
    "2. Add DATABASE_URL with your database connection string\n" +
    "3. Redeploy your application"
  );
  console.error('❌', error.message);
  throw error;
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
  if (error instanceof Error && (error.message.includes('ENOTFOUND') || error.message.includes('ECONNREFUSED') || error.message.includes('connect'))) {
        const deploymentError = new Error(
          `DATABASE CONNECTION FAILED: Unable to connect to database.\n\n` +
          `This typically indicates:\n` +
          `1. DATABASE_URL is not set in deployment secrets\n` +
          `2. Database server is not accessible from deployment environment\n` +
          `3. Network connectivity issues\n\n` +
          `Please verify:\n` +
          `- DATABASE_URL secret is properly configured\n` +
          `- Database allows connections from deployment IPs\n` +
          `- Database server is running and accessible\n\n` +
          `Database URL format (without credentials): ${process.env.DATABASE_URL ? process.env.DATABASE_URL.replace(/(:\/\/[^:]+:)[^@]+(@)/, '$1***$2') : 'Not set'}`
        );
        console.error('❌', deploymentError.message);
        throw deploymentError;
      }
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
        const deploymentError = new Error(
          `DEPLOYMENT FAILURE: Database connection failed after ${maxRetries} attempts.\n` +
          `Last error: ${error instanceof Error ? error.message : String(error)}\n\n` +
          `Common deployment fixes:\n` +
          `• Verify DATABASE_URL is correctly set in deployment secrets\n` +
          `• Check if database server is running and accessible\n` +
          `• Ensure firewall/security groups allow connections\n` +
          `• Verify database credentials are correct\n` +
          `• Check if database requires SSL connections\n\n` +
          `Database URL format (without credentials): ${process.env.DATABASE_URL ? process.env.DATABASE_URL.replace(/(:\/\/[^:]+:)[^@]+(@)/, '$1***$2') : 'Not set'}`
        );
        console.error('❌', deploymentError.message);
        throw deploymentError;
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
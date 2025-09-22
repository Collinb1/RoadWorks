import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { verifyDatabaseConnection, closeDatabaseConnection } from "./db";

// Environment variable validation for deployment
function validateRequiredEnvVars() {
  const requiredVars = ['DATABASE_URL'];
  const optionalReplitVars = ['REPL_ID', 'REPLIT_DOMAINS', 'SESSION_SECRET'];
  const missingVars = requiredVars.filter(varName => !process.env[varName]);
  const missingReplitVars = optionalReplitVars.filter(varName => !process.env[varName]);

  if (missingVars.length > 0) {
    console.error('❌ DEPLOYMENT ERROR: Missing required environment variables');
    console.error(`Missing variables: ${missingVars.join(', ')}`);
    console.error('');
  }

  if (missingReplitVars.length > 0) {
    console.warn('⚠️  WARNING: Missing Replit Auth environment variables');
    console.warn(`Missing variables: ${missingReplitVars.join(', ')}`);
    console.warn('Replit Auth will be disabled. Only local authentication will work.');
    console.warn('');
    console.error('💡 DEPLOYMENT FIX REQUIRED:');
    missingVars.forEach(varName => {
      if (varName === 'DATABASE_URL') {
        console.error('   - Add DATABASE_URL secret to your deployment configuration');
        console.error('   - Ensure your database is provisioned and accessible');
        console.error('   - Format: postgresql://user:password@host:port/database');
      } else if (varName === 'REPL_ID') {
        console.error('   - Add REPL_ID secret (your Replit app ID)');
      } else if (varName === 'REPLIT_DOMAINS') {
        console.error('   - Add REPLIT_DOMAINS secret (comma-separated list of allowed domains)');
      } else if (varName === 'SESSION_SECRET') {
        console.error('   - Add SESSION_SECRET secret (random string for session security)');
      }
    });
    console.error('');
    console.error('🔧 For Replit Deployments:');
    console.error('   1. Go to the Secrets tab in your deployment');
    console.error('   2. Add DATABASE_URL with your database connection string');
    console.error('   3. Redeploy your application');
    console.error('');
    process.exit(1);
  }
}

// Validate optional environment variables and log warnings
function validateOptionalEnvVars() {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.warn('Email credentials not configured. Set EMAIL_USER and EMAIL_PASS environment variables.');
  }

  if (!process.env.PRIVATE_OBJECT_DIR) {
    console.warn('PRIVATE_OBJECT_DIR not set. Object storage private files will not be available.');
  }

  if (!process.env.PUBLIC_OBJECT_SEARCH_PATHS) {
    console.warn('PUBLIC_OBJECT_SEARCH_PATHS not set. Object storage public files will not be available.');
  }
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Health check endpoint for deployment monitoring
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    pid: process.pid,
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
    database: !!process.env.DATABASE_URL,
    port: process.env.PORT || '5000',
    node_version: process.version,
    memory: process.memoryUsage()
  });
});

// Simple ping endpoint
app.get('/ping', (req, res) => {
  res.status(200).send('pong');
});

// Readiness check endpoint for deployment platforms
app.get('/ready', async (req, res) => {
  try {
    // Quick database connectivity check
    await verifyDatabaseConnection();
    res.status(200).json({
      status: 'ready',
      timestamp: new Date().toISOString(),
      database: 'connected'
    });
  } catch (error) {
    res.status(503).json({
      status: 'not ready',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
      error: error instanceof Error ? error.message : String(error)
    });
  }
});

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

// Global variable to track server instance for graceful shutdown
let serverInstance: any = null;
let isShuttingDown = false;

// Graceful shutdown handler
async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    console.log('Shutdown already in progress, forcing exit...');
    process.exit(1);
  }

  isShuttingDown = true;
  console.log(`\n${signal} received. Starting graceful shutdown...`);

  try {
    // Close server first to stop accepting new requests
    if (serverInstance) {
      console.log('Closing HTTP server...');
      await new Promise<void>((resolve, reject) => {
        serverInstance.close((err: Error | undefined) => {
          if (err) {
            console.error('Error closing HTTP server:', err.message);
            reject(err);
          } else {
            console.log('✓ HTTP server closed successfully');
            resolve();
          }
        });
      });
    }

    // Close database connections
    await closeDatabaseConnection();

    console.log('✓ Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    console.error('Error during graceful shutdown:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

// Register signal handlers for graceful shutdown
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGQUIT', () => gracefulShutdown('SIGQUIT'));

// Handle uncaught exceptions and unhandled rejections
process.on('uncaughtException', (error: Error) => {
  console.error('Uncaught Exception:', error.message);
  console.error('Stack:', error.stack);
  gracefulShutdown('UNCAUGHT_EXCEPTION');
});

process.on('unhandledRejection', (reason: unknown, promise: Promise<any>) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  gracefulShutdown('UNHANDLED_REJECTION');
});

// Helper function for cleanup and exiting
function cleanupAndExit() {
  console.log('Performing cleanup before exiting...');
  closeDatabaseConnection()
    .then(() => {
      console.log('✓ Database connections closed');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Error during database cleanup:', err.message);
      process.exit(1);
    });
}

// Main server initialization with comprehensive error handling and database verification
(async () => {
  try {
    console.log('🚀 Starting server initialization...');
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`Process ID: ${process.pid}`);

    // Step 1: Validate environment variables
    console.log('📋 Validating environment variables...');
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`Port: ${process.env.PORT || '5000'}`);
    console.log(`Database configured: ${!!process.env.DATABASE_URL}`);
    
    validateRequiredEnvVars();
    validateOptionalEnvVars();
    console.log('✓ Environment variables validated');

    // Step 2: Verify database connection before starting server
    console.log('🔌 Verifying database connection...');
    console.log(`Database URL format: ${process.env.DATABASE_URL ? process.env.DATABASE_URL.replace(/(:\/\/[^:]+:)[^@]+(@)/, '$1***$2') : 'Not set'}`);
    await verifyDatabaseConnection();
    console.log('✓ Database connection verified successfully');

    // Step 3: Setup authentication (disabled for simple password login)
    console.log("🔐 Authentication setup skipped (using simple client-side auth)...");

    // Step 4: Register routes
    console.log("🛣️ Registering routes...");
    await registerRoutes(app);
    console.log("✓ Routes registered successfully");

    // Initialize default work type categories (async, don't wait)
    const initWorkTypes = async () => {
      try {
        const { initializeDefaultWorkTypes } = await import("./initializeWorkTypes");
        await initializeDefaultWorkTypes();
        console.log("✓ Work type categories initialized");
      } catch (error) {
        console.error("⚠️ Warning: Could not initialize work type categories:", error);
      }
    };
    initWorkTypes(); // Don't await this

    // Start automatic expiration scheduler
    const { storage } = await import("./storage");

    // Run initial expiration check async (don't block startup)
    const runInitialExpirationCheck = async () => {
      try {
        const result = await storage.updateExpiredNotifications();
        console.log(`✓ Initial expiration check completed: ${result.message}`);
      } catch (error) {
        console.error("⚠️ Warning: Initial expiration check failed:", error);
      }
    };
    setTimeout(runInitialExpirationCheck, 5000); // Run after 5 seconds

    // Set up interval to check every 5 minutes (300000ms)
    const expirationInterval = setInterval(async () => {
      try {
        const result = await storage.updateExpiredNotifications();
        if (result.updated > 0) {
          console.log(`🕐 Automatic expiration: ${result.message}`);
        }
      } catch (error) {
        console.error("⚠️ Automatic expiration check failed:", error);
      }
    }, 5 * 60 * 1000); // 5 minutes

    // Clean up interval on shutdown
    process.on('SIGTERM', () => {
      clearInterval(expirationInterval);
    });
    process.on('SIGINT', () => {
      clearInterval(expirationInterval);
    });

    console.log("✓ Automatic expiration scheduler started (checks every 5 minutes)");

    // Global error handler
    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";

      console.error(`Application error [${status}]: ${err.message}`);
      if (status >= 500) {
        console.error('Stack trace:', err.stack);
      }

      res.status(status).json({ message });
    });

    // Step 5: Start the server first
    const port = parseInt(process.env.PORT || '5000', 10);

    // Validate port number
    if (isNaN(port) || port < 1 || port > 65535) {
      throw new Error(`Invalid port number: ${process.env.PORT}. Must be between 1 and 65535.`);
    }

    console.log('🌐 Starting server on port', port, '...');
    console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`🆔 Process ID: ${process.pid}`);

    // Start server with proper error handling
    const server = app.listen(port, '0.0.0.0', () => {
      console.log(`✅ Server successfully started on http://0.0.0.0:${port}`);
      console.log(`🌍 Server ready and accepting connections`);
      
      // Send ready signal for health checks
      if (process.send) {
        process.send('ready');
      }
    });

    server.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        console.log(`❌ Port ${port} is already in use. Trying to find available port...`);

        // Try alternative ports
        const alternativePorts = [5001, 5002, 5003, 3000, 8000];
        let portFound = false;

        for (const altPort of alternativePorts) {
          try {
            const altServer = app.listen(altPort, '0.0.0.0', () => {
              console.log(`✅ Server started on alternative port http://0.0.0.0:${altPort}`);
              portFound = true;
            });

            altServer.on('error', (altError: any) => {
              if (altError.code !== 'EADDRINUSE') {
                console.error(`Error on port ${altPort}:`, altError);
              }
            });

            if (portFound) break;
          } catch (err) {
            continue;
          }
        }

        if (!portFound) {
          console.error('❌ Could not find any available port. Please manually stop other processes.');
          process.exit(1);
        }
      } else {
        console.error('❌ Server failed to start:', error.message);
        console.error('❌ DEPLOYMENT FAILURE: Server initialization failed');
        console.error('Error:', error);
        console.error('Stack trace:', error.stack);

        console.log('\n🔍 DEPLOYMENT DEBUGGING INFO:');
        console.log('Environment:', process.env.NODE_ENV || 'development');
        console.log('Port:', port);
        console.log('DATABASE_URL configured:', !!process.env.DATABASE_URL);
        console.log('Process ID:', process.pid);
        console.log('Working directory:', process.cwd());
        console.log('Node version:', process.version);

        cleanupAndExit();
      }
    });

    // Graceful shutdown handling
    process.on('SIGTERM', () => {
      console.log('📥 Received SIGTERM, shutting down gracefully...');
      server.close(() => {
        console.log('✅ HTTP server closed');
        cleanupAndExit();
      });
    });

    process.on('SIGINT', () => {
      console.log('📥 Received SIGINT, shutting down gracefully...');
      server.close(() => {
        console.log('✅ HTTP server closed');
        cleanupAndExit();
      });
    });

    serverInstance = server; // Assign to serverInstance for potential use in gracefulShutdown

    // Step 6: Setup Vite or static serving after server is started
    console.log('⚡ Setting up frontend serving...');
    if (app.get("env") === "development") {
      await setupVite(app, server);
      console.log('✓ Vite development server configured');
    } else {
      serveStatic(app);
      console.log('✓ Static file serving configured');
    }

    console.log('✅ Server initialization completed successfully');
    log(`serving on port ${port}`);
    console.log(`📍 Server URL: http://0.0.0.0:${port}`);

  } catch (error) {
    console.error('❌ DEPLOYMENT FAILURE: Server initialization failed');
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);

    if (error instanceof Error && error.stack) {
      console.error('Stack trace:', error.stack);
    }

    // Enhanced deployment debugging information
    console.error('');
    console.error('🔍 DEPLOYMENT DEBUGGING INFO:');
    console.error(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.error(`Port: ${process.env.PORT || '5000'}`);
    console.error(`DATABASE_URL configured: ${!!process.env.DATABASE_URL}`);
    console.error(`Process ID: ${process.pid}`);
    console.error(`Working directory: ${process.cwd()}`);
    console.error(`Node version: ${process.version}`);

    // Check if this is a database-related error
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('DATABASE_URL') || errorMessage.includes('database') || errorMessage.includes('connect')) {
      console.error('');
      console.error('📡 DATABASE CONNECTION ISSUE DETECTED:');
      console.error('   - Verify DATABASE_URL is set in deployment secrets');
      console.error('   - Check database server is running and accessible');
      console.error('   - Ensure database allows connections from your deployment IP');
      console.error('   - Verify database credentials are correct');
    }

    // Attempt graceful cleanup before exit
    try {
      await closeDatabaseConnection();
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError instanceof Error ? cleanupError.message : String(cleanupError));
    }

    process.exit(1);
  }
})().catch(async (error) => {
  console.error('❌ Unhandled error during server initialization:', error);

  // Attempt graceful cleanup before exit
  try {
    await closeDatabaseConnection();
  } catch (cleanupError) {
    console.error('Error during cleanup:', cleanupError instanceof Error ? cleanupError.message : String(cleanupError));
  }

  process.exit(1);
});
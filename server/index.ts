import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { verifyDatabaseConnection, closeDatabaseConnection } from "./db";

// Environment variable validation for Cloud Run deployment
function validateRequiredEnvVars() {
  const requiredVars = ['DATABASE_URL'];
  const missingVars = requiredVars.filter(varName => !process.env[varName]);
  
  if (missingVars.length > 0) {
    console.error(`Missing required environment variables: ${missingVars.join(', ')}`);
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

// Main server initialization with comprehensive error handling and database verification
(async () => {
  try {
    console.log('🚀 Starting server initialization...');
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`Process ID: ${process.pid}`);
    
    // Step 1: Validate environment variables
    console.log('📋 Validating environment variables...');
    validateRequiredEnvVars();
    validateOptionalEnvVars();
    console.log('✓ Environment variables validated');

    // Step 2: Verify database connection before starting server
    console.log('🔌 Verifying database connection...');
    await verifyDatabaseConnection();

    // Step 3: Initialize Express routes
    console.log('🛣️ Registering routes...');
    const server = await registerRoutes(app);
    serverInstance = server;
    console.log('✓ Routes registered successfully');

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

    // Step 4: Setup Vite or static serving
    console.log('⚡ Setting up frontend serving...');
    if (app.get("env") === "development") {
      await setupVite(app, server);
      console.log('✓ Vite development server configured');
    } else {
      serveStatic(app);
      console.log('✓ Static file serving configured');
    }

    // Step 5: Start the server
    const port = parseInt(process.env.PORT || '5000', 10);
    
    // Validate port number
    if (isNaN(port) || port < 1 || port > 65535) {
      throw new Error(`Invalid port number: ${process.env.PORT}. Must be between 1 and 65535.`);
    }

    console.log(`🌐 Starting server on port ${port}...`);

    await new Promise<void>((resolve, reject) => {
      server.listen({
        port,
        host: "0.0.0.0",
        reusePort: true,
      }, (err?: Error) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });

      // Handle server startup errors
      server.on('error', (err: Error) => {
        console.error('❌ Server failed to start:', err.message);
        reject(err);
      });
    });

    console.log('✅ Server initialization completed successfully');
    log(`serving on port ${port}`);
    console.log(`📍 Server URL: http://0.0.0.0:${port}`);

  } catch (error) {
    console.error('❌ Failed to initialize server:', error instanceof Error ? error.message : String(error));
    
    if (error instanceof Error && error.stack) {
      console.error('Stack trace:', error.stack);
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

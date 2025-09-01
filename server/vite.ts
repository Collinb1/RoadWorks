import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer, createLogger } from "vite";
import { type Server } from "http";
import viteConfig from "../vite.config";
import { nanoid } from "nanoid";

const viteLogger = createLogger();

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    // Skip API routes
    if (url.startsWith('/api/')) {
      return next();
    }

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html",
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(import.meta.dirname, '../dist/public');

  if (!fs.existsSync(distPath)) {
    console.warn(`Build directory not found at ${distPath}. Attempting to serve from alternate locations.`);

    // Try alternate build paths
    const alternatePaths = [
      path.resolve(import.meta.dirname, '../client/dist'),
      path.resolve(import.meta.dirname, '../dist'),
      path.resolve(process.cwd(), 'dist/public'),
      path.resolve(process.cwd(), 'client/dist')
    ];

    let foundPath = null;
    for (const altPath of alternatePaths) {
      if (fs.existsSync(altPath)) {
        foundPath = altPath;
        break;
      }
    }

    if (!foundPath) {
      throw new Error(`Build directory not found. Checked paths: ${distPath}, ${alternatePaths.join(', ')}. Run 'npm run build' first.`);
    }

    console.log(`Using alternate build path: ${foundPath}`);
    app.use(express.static(foundPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(foundPath, 'index.html'));
    });
    return;
  }

  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.resolve(distPath, 'index.html'));
  });
}
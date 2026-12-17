// API GATEWAY — shared, owner Abdelrahman.
// Single public entry point: /api/<service-path> is proxied to the owning service (prefix /api removed).
// Streams SSE and long-polling responses, proxies WebSocket upgrades (/socket.io → chat-service),
// applies CORS, and hides every /internal/* route from the internet.
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { AppModule } from './app.module';
import { findRoute, targetFor } from './routes';

async function bootstrap() {
  // bodyParser: false — the gateway must forward request bodies untouched.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const logger = new Logger('Gateway');

  const origins = (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',').map((o) => o.trim());
  app.enableCors({ origin: origins, credentials: true });

  // 1) Never expose internal endpoints publicly.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.includes('/internal/') || req.path.endsWith('/internal')) {
      return res.status(404).json({ statusCode: 404, error: 'Not Found', message: 'Not found', path: req.originalUrl });
    }
    next();
  });

  // 2) Proxy everything under /api and /socket.io.
  const proxy = createProxyMiddleware<Request, Response>({
    pathFilter: (path) => Boolean(findRoute(path)),
    router: (req) => targetFor(findRoute(req.url ?? '')!),
    target: 'http://localhost', // replaced per request by router()
    changeOrigin: true,
    xfwd: true,
    pathRewrite: (path) => (path.startsWith('/api/') ? path.slice(4) : path),
    proxyTimeout: 60_000, // long polling holds requests for up to 25 s
    timeout: 60_000,
    on: {
      proxyRes: (proxyRes) => {
        // Keep Server-Sent Events streaming (no buffering by proxies in front of us).
        if (String(proxyRes.headers['content-type'] ?? '').includes('text/event-stream')) {
          proxyRes.headers['x-accel-buffering'] = 'no';
          proxyRes.headers['cache-control'] = 'no-cache';
        }
      },
      error: (err, req, res) => {
        const route = findRoute((req as Request).url ?? '');
        logger.warn(`Proxy error for ${(req as Request).url}: ${err.message}`);
        if (res && 'writeHead' in res && !(res as Response).headersSent) {
          (res as Response).writeHead(502, { 'Content-Type': 'application/json' });
          (res as Response).end(
            JSON.stringify({
              statusCode: 502,
              error: 'Bad Gateway',
              message: `${route?.service ?? 'Service'} is unavailable (it may be starting up — try again in a minute)`,
              path: (req as Request).url,
              timestamp: new Date().toISOString(),
            }),
          );
        }
      },
    },
  });
  app.use(proxy);

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
  // WebSocket upgrades (Socket.IO) do not pass through Express middleware: hand them to the proxy.
  app.getHttpServer().on('upgrade', proxy.upgrade);
  logger.log(`gateway listening on http://localhost:${port} (CORS: ${origins.join(', ')})`);
}
void bootstrap();

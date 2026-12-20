import { Controller, Get } from '@nestjs/common';
import { ROUTES, targetFor } from './routes';

@Controller('health')
export class HealthController {
  /** GET /health — the gateway itself */
  @Get()
  check() {
    return { status: 'ok', service: 'gateway', uptimeSeconds: Math.round(process.uptime()) };
  }

  /**
   * GET /health/all — calls GET /health on every service (in parallel).
   * Open it before a demo: it also WAKES sleeping Render free services (allow ~1 minute).
   */
  @Get('all')
  async all() {
    const results = await Promise.all(
      ROUTES.map(async (route) => {
        const started = Date.now();
        try {
          const res = await fetch(`${targetFor(route)}/health`, { signal: AbortSignal.timeout(70_000) });
          const body = (await res.json().catch(() => ({}))) as { database?: string };
          return { service: route.service, up: res.ok, status: res.status, database: body.database, ms: Date.now() - started };
        } catch (err) {
          return { service: route.service, up: false, error: (err as Error).message, ms: Date.now() - started };
        }
      }),
    );
    return { allUp: results.every((r) => r.up), services: results };
  }
}

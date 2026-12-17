// Example unit test. Put your own tests next to this file (test/*.spec.ts).
import { HealthController } from '../src/health/health.controller';

describe('HealthController', () => {
  it('reports ok and the database state', () => {
    const controller = new HealthController({ readyState: 1 } as any);
    const result = controller.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('notification-service');
    expect(result.database).toBe('up');
  });
});

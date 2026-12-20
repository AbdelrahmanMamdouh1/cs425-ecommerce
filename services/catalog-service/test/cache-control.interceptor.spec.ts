import { of, lastValueFrom } from 'rxjs';
import { CacheControlInterceptor } from '../src/shared-in-service/interceptors/cache-control.interceptor';

describe('CacheControlInterceptor', () => {
  const interceptor = new CacheControlInterceptor();

  function run(method: string, existing?: string) {
    const headers: Record<string, string> = existing ? { 'Cache-Control': existing } : {};
    const response = {
      headersSent: false,
      getHeader: (k: string) => headers[k],
      setHeader: jest.fn((k: string, v: string) => (headers[k] = v)),
    };
    const context: any = { switchToHttp: () => ({ getRequest: () => ({ method }), getResponse: () => response }) };
    return lastValueFrom(interceptor.intercept(context, { handle: () => of('ok') })).then(() => ({ headers, response }));
  }

  it('adds public caching to a GET', async () => {
    const { headers } = await run('GET');
    expect(headers['Cache-Control']).toBe('public, max-age=30');
  });

  it('keeps a policy the handler already set (admin list: no-store)', async () => {
    const { headers, response } = await run('GET', 'no-store');
    expect(headers['Cache-Control']).toBe('no-store');
    expect(response.setHeader).not.toHaveBeenCalled();
  });

  it('does nothing for POST', async () => {
    const { response } = await run('POST');
    expect(response.setHeader).not.toHaveBeenCalled();
  });
});

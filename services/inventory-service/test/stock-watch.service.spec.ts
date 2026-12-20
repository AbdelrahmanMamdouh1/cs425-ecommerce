import { StockWatchService } from '../src/inventory/stock-watch.service';

describe('StockWatchService (long polling)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('wakes a waiting request when its product changes', async () => {
    const watch = new StockWatchService();
    const reg = watch.register('p1', 25000);
    watch.notify('p1');
    await expect(reg.promise).resolves.toBe(true);
    expect(watch.count()).toBe(0);
  });

  it('answers false after the timeout', async () => {
    const watch = new StockWatchService();
    const reg = watch.register('p1', 25000);
    jest.advanceTimersByTime(25000);
    await expect(reg.promise).resolves.toBe(false);
    expect(watch.count()).toBe(0);
  });

  it('the dashboard (any product) is woken by every change; other products are not', async () => {
    const watch = new StockWatchService();
    const any = watch.register(null, 25000);
    const other = watch.register('p2', 25000);
    watch.notify('p1');
    await expect(any.promise).resolves.toBe(true);
    expect(watch.count()).toBe(1); // p2 still waiting
    other.cancel();
    await expect(other.promise).resolves.toBe(false);
    expect(watch.count()).toBe(0); // disconnected client cleaned up
  });
});

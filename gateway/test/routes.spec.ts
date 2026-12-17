import { findRoute } from '../src/routes';

describe('gateway routes', () => {
  it('maps public prefixes to services', () => {
    expect(findRoute('/api/cart')?.service).toBe('cart-service');
    expect(findRoute('/api/cart/items/1')?.service).toBe('cart-service');
    expect(findRoute('/api/products?search=x')?.service).toBe('catalog-service');
    expect(findRoute('/socket.io/?EIO=4')?.service).toBe('chat-service');
  });
  it('ignores unknown paths', () => {
    expect(findRoute('/api/cartx')).toBeUndefined();
    expect(findRoute('/health')).toBeUndefined();
  });
});

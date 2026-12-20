import { canTransition, OrderStatus } from '../src/orders/constants/order-status';

describe('order state machine (canTransition)', () => {
  it.each([
    [OrderStatus.PENDING_PAYMENT, OrderStatus.PAID],
    [OrderStatus.PENDING_PAYMENT, OrderStatus.PAYMENT_FAILED],
    [OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELLED],
    [OrderStatus.PAYMENT_FAILED, OrderStatus.PAID],
    [OrderStatus.PAYMENT_FAILED, OrderStatus.CANCELLED],
    [OrderStatus.PAID, OrderStatus.SHIPPED],
    [OrderStatus.SHIPPED, OrderStatus.DELIVERED],
  ])('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    [OrderStatus.PAID, OrderStatus.CANCELLED],
    [OrderStatus.PAID, OrderStatus.DELIVERED],
    [OrderStatus.PENDING_PAYMENT, OrderStatus.SHIPPED],
    [OrderStatus.DELIVERED, OrderStatus.SHIPPED],
    [OrderStatus.CANCELLED, OrderStatus.PAID],
  ])('rejects %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });
});

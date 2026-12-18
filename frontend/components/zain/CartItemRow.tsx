'use client';
// One row of the cart table on /cart: quantity − / +, remove, line total.
import Link from 'next/link';
import type { CartItem } from './types';

const MAX_QUANTITY = 20;

export function formatPrice(value: number): string {
  return `${value.toFixed(2)} EGP`;
}

interface Props {
  item: CartItem;
  busy: boolean;
  onQuantity: (productId: string, quantity: number) => void;
  onRemove: (productId: string) => void;
}

export default function CartItemRow({ item, busy, onQuantity, onRemove }: Props) {
  return (
    <tr className="border-t border-slate-200">
      <td className="py-3 pr-3">
        <div className="flex items-center gap-3">
          {item.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.image} alt="" className="h-12 w-12 rounded object-cover" />
          ) : (
            <div className="h-12 w-12 rounded bg-slate-200" />
          )}
          <Link href={`/products/${item.productId}`} className="font-medium hover:text-[var(--brand)]">
            {item.name}
          </Link>
        </div>
      </td>
      <td className="py-3 pr-3 text-right">{formatPrice(item.price)}</td>
      <td className="py-3 pr-3">
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            className="h-7 w-7 rounded border border-slate-300 hover:bg-slate-100 disabled:opacity-40"
            onClick={() => onQuantity(item.productId, item.quantity - 1)}
            disabled={busy || item.quantity <= 1}
            aria-label={`Decrease quantity of ${item.name}`}
          >
            −
          </button>
          <span className="w-6 text-center">{item.quantity}</span>
          <button
            type="button"
            className="h-7 w-7 rounded border border-slate-300 hover:bg-slate-100 disabled:opacity-40"
            onClick={() => onQuantity(item.productId, item.quantity + 1)}
            disabled={busy || item.quantity >= MAX_QUANTITY}
            aria-label={`Increase quantity of ${item.name}`}
          >
            +
          </button>
        </div>
      </td>
      <td className="py-3 pr-3 text-right font-medium">{formatPrice(item.price * item.quantity)}</td>
      <td className="py-3 text-right">
        <button
          type="button"
          className="text-sm text-red-600 hover:underline disabled:opacity-40"
          onClick={() => onRemove(item.productId)}
          disabled={busy}
        >
          Remove
        </button>
      </td>
    </tr>
  );
}

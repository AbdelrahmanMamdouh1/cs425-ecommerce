'use client';
// PLACEHOLDER (base code). Owner: Abdelrahman Mamdouh — replace with the real long-polling stock badge.

export default function LiveStock({ productId }: { productId: string }) {
  return <span className="text-sm text-slate-500">Stock for {productId}: coming soon (long polling)</span>;
}

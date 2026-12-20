'use client';
// Product photos: one big image + clickable thumbnails (client component because it keeps the selected index).
import { useState } from 'react';
import { PLACEHOLDER_IMAGE } from './ProductCard';

export default function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const list = images.length > 0 ? images : [PLACEHOLDER_IMAGE];
  const [selected, setSelected] = useState(0);
  return (
    <div className="space-y-4">
      <div className="aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={list[selected]} alt={name} className="h-full w-full object-cover" />
      </div>
      {list.length > 1 && (
        <ul className="grid grid-cols-4 gap-3">
          {list.map((src, i) => (
            <li key={src}>
              <button onClick={() => setSelected(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={i === selected}
                className={`block aspect-square w-full overflow-hidden rounded-xl border-2 transition ${
                  i === selected ? 'border-brand-600' : 'border-transparent opacity-70 hover:opacity-100'
                }`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

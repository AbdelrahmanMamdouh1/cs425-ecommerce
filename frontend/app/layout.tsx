// BASE FILE (shared, owner Abdelrahman) — do not modify.
import type { Metadata } from 'next';
import Navbar from '@/components/shared/Navbar';
import './globals.css';

export const metadata: Metadata = {
  title: 'CS425 Shop',
  description: 'CS425 Service-Oriented Computing — e-commerce team project',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Navbar />
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}

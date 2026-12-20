// BASE FILE (shared, owner Abdelrahman). Rendering: inherited — the root layout wraps every page (header, main, footer).
import type { Metadata } from 'next';
import Navbar from '@/components/shared/Navbar';
import Footer from '@/components/shared/Footer';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Shop Easily — shop electronics, fashion, home & more', template: '%s · Shop Easily' },
  description: 'Shop Easily — fashion, electronics, home, sports and beauty with live stock and tracked delivery. A CS425 team project.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <Navbar />
        <main className="container-page w-full flex-1 py-8">{children}</main>
        <Footer />
      </body>
    </html>
  );
}

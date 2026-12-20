'use client';
// Shared (owner Abdelrahman). Last-resort error page, used only if the ROOT layout itself fails
// (then app/error.tsx cannot render, so this file brings its own <html> and <body>).
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100vh', margin: 0 }}>
        <div style={{ textAlign: 'center' }}>
          <h1>Something went wrong</h1>
          <p>Please try again in a moment.</p>
          <button onClick={reset} style={{ padding: '10px 18px', borderRadius: 8, border: 0, background: '#4f46e5', color: '#fff' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}

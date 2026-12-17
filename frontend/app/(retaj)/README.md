# Route group of Retaj

Only Retaj creates files in this folder. Route groups (folders in parentheses) do not appear in the URL:
`app/(retaj)/x/page.tsx` is served at `/x`.

Your URLs: /support/chat, /admin/support (CSR), /track/[trackingNo] (SSR), /shipping-info (SSG), /support (ISR)

Every page must declare its rendering method explicitly (see AGENTS.md → "Rendering methods").

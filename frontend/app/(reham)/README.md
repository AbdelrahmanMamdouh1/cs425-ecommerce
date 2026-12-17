# Route group of Reham

Only Reham creates files in this folder. Route groups (folders in parentheses) do not appear in the URL:
`app/(reham)/x/page.tsx` is served at `/x`.

Your URLs: /checkout, /checkout/pay/[paymentId], /admin/webhooks (CSR), /orders, /orders/[id] (SSR), /payment-methods (SSG), /best-sellers (ISR)

Every page must declare its rendering method explicitly (see AGENTS.md → "Rendering methods").

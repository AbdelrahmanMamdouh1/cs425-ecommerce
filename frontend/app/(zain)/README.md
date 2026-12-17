# Route group of Zain

Only Zain creates files in this folder. Route groups (folders in parentheses) do not appear in the URL:
`app/(zain)/x/page.tsx` is served at `/x`.

Your URLs: /cart (CSR), /notifications (SSR), /notification-types (SSG), /trending (ISR)

Every page must declare its rendering method explicitly (see AGENTS.md → "Rendering methods").

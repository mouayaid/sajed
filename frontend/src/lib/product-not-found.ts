import { storefrontRoutes } from "@/config/navigation";
import { storeConfig } from "@/config/store";

export const productNotFound = {
  title: "Produkt nicht gefunden",
  description: "Dieses Produkt ist im Sortiment derzeit nicht verfügbar.",
  action: "Alle Produkte ansehen",
} as const;

export function productNotFoundResponse(method: string) {
  // A self-contained document remains usable even when App Router cannot hydrate.
  const html = `<!doctype html>
<html lang="${storeConfig.language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="color-scheme" content="light dark">
  <title>${productNotFound.title} | ${storeConfig.name}</title>
  <style>
    body { margin: 2rem auto; max-width: 46rem; padding: 1rem; font: 1rem/1.5 system-ui, sans-serif; }
    main { padding: clamp(1rem, 5vw, 2rem); border: 1px solid currentColor; border-radius: .625rem; }
    h1 { margin-top: 0; line-height: 1.2; }
    a { display: inline-flex; align-items: center; min-height: 44px; color: inherit; }
    a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
    @media (prefers-color-scheme: light) {
      body { background: #e8dfd2; color: #344e41; }
      main { background: #f3ece2; }
    }
  </style>
</head>
<body>
  <main>
    <h1>${productNotFound.title}</h1>
    <p>${productNotFound.description}</p>
    <a href="${storefrontRoutes.products.href}">${productNotFound.action}</a>
  </main>
</body>
</html>`;

  return new Response(method === "HEAD" ? null : html, {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

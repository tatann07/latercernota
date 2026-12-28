export default `<!doctype html>
<html lang="es-MX">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="theme-color" content="#0e0c0b" />
    <meta
      name="description"
      content="Explora perfumería de diseñador, árabe y de nicho en LA TERCER NOTA."
    />
    <title>LA TERCER NOTA</title>
    <link rel="icon" href="/mark.svg" />
    <link rel="preload" href="/media/title.woff2" as="font" crossorigin />
    <link rel="stylesheet" href="/style.css?v=__RELEASE__" />
    <link rel="stylesheet" href="/atelier.css?v=__RELEASE__" />
    <script src="/updates.js?v=__RELEASE__" data-release="__RELEASE__" defer></script>
    <link rel="stylesheet" href="/nota.css?v=__RELEASE__" />
    <script src="/nota-ui.js?v=__RELEASE__" defer></script>
    <script src="/app.js?v=__RELEASE__" defer></script>
    <script src="/suite.js?v=__RELEASE__" defer></script>
  </head>
  <body>
    <a href="#contenido" class="skip">Saltar al contenido</a>
    <div id="app" aria-live="polite">Cargando colección…</div>
    <dialog id="drawer"></dialog>
    <div id="notice" role="status"></div>
  </body>
</html>
`;

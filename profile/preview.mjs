import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 4173);
const host = '127.0.0.1';

function showTheme(readme, theme) {
  return readme.replace(/<source [^>]+>/g, '').replaceAll('-light.svg', `-${theme}.svg`);
}

createServer(async (request, response) => {
  try {
    if (request.url === '/') {
      const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GitHub profile preview</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#eaeef2;font:16px system-ui,sans-serif}
  main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,640px),1fr));gap:16px;padding:16px;margin:auto;max-width:1810px}
  section{border-radius:12px;padding:clamp(12px,2vw,32px)}
  .light{background:#fff;color:#1f2328}.dark{background:#0d1117;color:#f0f6fc}
  h1{margin:0 0 16px;font-size:20px}
  p{margin:0 0 16px}p:last-child{margin-bottom:0}
  img{vertical-align:middle;max-width:100%}
</style>
<main>
  <section class="light"><h1>Light</h1>${showTheme(readme, 'light')}</section>
  <section class="dark"><h1>Dark</h1>${showTheme(readme, 'dark')}</section>
</main>
</html>`);
      return;
    }

    const file = request.url?.match(/^\/profile\/cards\/([a-z0-9-]+-(?:light|dark)\.svg)$/)?.[1];
    if (file) {
      const card = await readFile(new URL(`cards/${file}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      response.end(card);
      return;
    }
    response.writeHead(404).end();
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(error);
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, host, () => console.log(`GitHub profile preview at http://${host}:${port}`));

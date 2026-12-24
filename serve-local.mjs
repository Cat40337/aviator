// Local preview with the isolation headers required for page memory measurement.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const game = new URL('./aviator.html', import.meta.url);
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (!['GET', 'HEAD'].includes(req.method) || !['/', '/aviator.html'].includes(path)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const html = await readFile(game);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    res.end(html);
  } catch {
    res.writeHead(500).end('Cannot read aviator.html');
  }
});

server.listen(Number(process.env.PORT || 5173), '127.0.0.1', () => {
  console.log('Aviator  http://127.0.0.1:' + server.address().port + '/');
});

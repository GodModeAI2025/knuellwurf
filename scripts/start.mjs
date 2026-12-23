// Nur für Browser, die einer per Doppelklick geöffneten Datei keine Kamera geben.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const page = readFileSync(new URL('../index.html', import.meta.url)), port = Number(process.env.PORT ?? 8123);
createServer((request, response) => {
  if (request.url !== '/') return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));

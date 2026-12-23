// Schneidet aus den fertigen Räumen die kleinen Bilder für die Raumauswahl.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { ROOMS } from '../src/raum.js';

process.chdir(import.meta.dirname + '/../raum');
const browser = await chromium.launch(), page = await browser.newPage();
for (const key in ROOMS) {
  const small = await page.evaluate(async (src) => {
    const image = Object.assign(new Image(), { src }), c = Object.assign(document.createElement('canvas'), { width: 400, height: 250 }), g = c.getContext('2d');
    await image.decode();
    const n = image.naturalWidth; g.imageSmoothingQuality = 'high'; g.drawImage(image, 0.16 * n, 0.34 * n, 0.68 * n, 0.425 * n, 0, 0, 400, 250);
    return c.toDataURL('image/webp', 0.82).split(',')[1];
  }, `data:image/webp;base64,${readFileSync(key + '.webp', 'base64')}`);
  writeFileSync(key + '-klein.webp', small, 'base64');
}
await browser.close();

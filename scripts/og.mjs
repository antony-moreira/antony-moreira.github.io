// Generates the social preview images (og:image) into public/og/<lang>/<card>.jpg.
// Builds the hidden card pages (src/pages/og) into .og-build/, serves them locally and
// screenshots each one at 1200×630 with headless Chrome, then converts to JPEG (macOS sips).
// Usage: npm run og   (re-run after changing a project's title, summary, stack or cover)
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const OUT = '.og-build';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' };

rmSync(OUT, { recursive: true, force: true });
execFileSync('npx', ['astro', 'build', '--outDir', OUT], { stdio: 'inherit', env: { ...process.env, OG_BUILD: '1' } });

const server = createServer((req, res) => {
  let p = join(OUT, decodeURIComponent(req.url.split('?')[0]));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(readFileSync(p));
});
await new Promise((r) => server.listen(4399, r));

try {
  for (const lang of readdirSync(join(OUT, 'og'))) {
    mkdirSync(join('public/og', lang), { recursive: true });
    // only card pages (directories): the build also copies public/og/*.jpg in here
    for (const card of readdirSync(join(OUT, 'og', lang)).filter((c) => statSync(join(OUT, 'og', lang, c)).isDirectory())) {
      const png = join(OUT, `${lang}-${card}.png`);
      // async: the local server runs in this same process and must keep answering
      await promisify(execFile)(CHROME, [
        '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
        '--window-size=1200,630', '--virtual-time-budget=4000', `--screenshot=${png}`,
        `http://localhost:4399/og/${lang}/${card}/`,
      ], { timeout: 60_000 });
      const jpg = join('public/og', lang, `${card}.jpg`);
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', png, '--out', jpg], { stdio: 'ignore' });
      console.log('✓', jpg);
    }
  }
} finally {
  server.close();
  rmSync(OUT, { recursive: true, force: true });
}

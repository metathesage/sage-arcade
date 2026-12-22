import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const NPX = process.platform === 'win32' ? process.execPath : 'npx';
const NPX_PREFIX = process.platform === 'win32' ? [path.join(process.env.APPDATA || '', 'npm/node_modules/npm/bin/npx-cli.js')] : [];
const out = path.join(root, 'hosting');
const catalog = JSON.parse(readFileSync(path.join(root, 'games.json'), 'utf8'));
const games = Array.isArray(catalog) ? catalog : catalog.games;
const LIMIT = 24 * 1024 * 1024;
const skipDirs = new Set(['node_modules', '.git', '.worktrees', 'attic', '_bak', 'tmp', 'qa', 'docs', 'design', 'release', '.cloudflare', 'dist-ssr', 'halo-waifu-unity', 'halo-waifu-unity-webgl']);
const skipFiles = /(?:^|_)(?:test|tests|capture|screenshot|screenshots|testout|tmp)(?:[._-]|$)|\.(?:rar|zip|bat|py|md|txt|log|tmp|bak|cfg|import)$/i;
const headers = {};

function sourceFor(game) {
  if (game.single_file) return null;
  const dist = path.join(game.path, 'dist');
  return existsSync(path.join(dist, 'index.html')) ? dist : game.path;
}

function copyFiltered(source, destination, raw = false) {   // raw: ship every file (self-contained builds whose data is .txt)
  if (!existsSync(source)) throw new Error(`Missing source: ${source}`);
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (!raw && (skipDirs.has(entry.name) || skipFiles.test(entry.name))) continue;
    const input = path.join(source, entry.name);
    const output = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      mkdirSync(output, { recursive: true });
      copyFiltered(input, output, raw);
    } else {
      cpSync(input, output);
    }
  }
}

// Games that import straight from /node_modules (unbundled demos) need those packages staged with them.
// Only packages actually referenced by the staged html/js/css are copied; three's heavyweight
// examples trees (nodes, webgpu) are pruned since no staged game imports them.
function stageNodeModules(source, destination) {
  const packages = new Set();
  const scan = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) { if (!skipDirs.has(entry.name)) scan(file); continue; }
      if (!/\.(?:html?|js|mjs|css)$/i.test(entry.name) || statSync(file).size > 4 * 1024 * 1024) continue;
      for (const match of readFileSync(file, 'utf8').matchAll(/node_modules\/((?:@[\w.-]+\/)?[\w.-]+)/g)) packages.add(match[1]);
    }
  };
  scan(destination);
  const modules = path.join(source, 'node_modules');
  if (!packages.size || !existsSync(modules)) return;
  for (const name of packages) {
    const from = path.join(modules, name), to = path.join(destination, 'node_modules', name);
    if (!existsSync(from)) { console.log(`  node_modules/${name}: referenced but not installed`); continue; }
    mkdirSync(to, { recursive: true });
    copyFiltered(from, to);
    for (const heavy of ['examples/jsm/nodes', 'examples/jsm/webgpu']) rmSync(path.join(to, heavy), { recursive: true, force: true });
    console.log(`  staged node_modules/${name}`);
  }
}

// Windows dev serves case-insensitively; a Worker does not. Games that ship an
// "Assets" tree but request "./assets/..." 404 in production, so align the casing.
function fixAssetCase(destination) {
  const upper = path.join(destination, 'Assets');
  if (!existsSync(upper)) return;
  const requestsLower = (() => {
    let found = false;
    const scan = (directory) => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (found) return;
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) { if (entry.name !== 'Assets') scan(file); continue; }
        if (/\.(?:html?|js|mjs)$/i.test(entry.name) && statSync(file).size < 4 * 1024 * 1024 && /["'`]\.?\/?assets\//.test(readFileSync(file, 'utf8'))) found = true;
      }
    };
    scan(destination);
    return found;
  })();
  if (!requestsLower) return;
  renameSync(upper, path.join(destination, 'assets'));
  for (const name of readdirSync(path.join(destination, 'assets'), { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const lower = name.name.toLowerCase();
    if (lower !== name.name && !existsSync(path.join(destination, 'assets', lower))) renameSync(path.join(destination, 'assets', name.name), path.join(destination, 'assets', lower));
  }
}

function externalizeDataUris(file) {
  if (statSync(file).size <= LIMIT || !/\.html?$/i.test(file)) return;
  const directory = path.dirname(file);
  let html = readFileSync(file, 'utf8');
  const pattern = /data:([\w.+-]+\/[\w.+-]+(?:;[\w=.+-]+)*);base64,([A-Za-z0-9+/=]+)/g;
  const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'video/mp4': 'mp4', 'font/woff': 'woff', 'font/woff2': 'woff2', 'font/ttf': 'ttf', 'font/otf': 'otf', 'application/octet-stream': 'bin', 'application/json': 'json', 'model/gltf-binary': 'glb' };
  for (const match of html.matchAll(pattern)) {
    const blob = Buffer.from(match[2], 'base64');
    if (!blob.length) continue;
    const mime = match[1].split(';')[0].toLowerCase();
    const extension = extensions[mime] || 'bin';
    const filename = `${createHash('sha256').update(blob).digest('hex').slice(0, 24)}.${extension}`;
    const target = path.join(directory, 'assets', filename);
    mkdirSync(path.dirname(target), { recursive: true });
    if (blob.length > LIMIT) {
      writeFileSync(target, gzipSync(blob, { level: 9 }));
      headers[`/assets/${filename}`] = { 'Content-Encoding': 'gzip' };
    } else writeFileSync(target, blob);
    html = html.replace(match[0], `/assets/${filename}`);
  }
  writeFileSync(file, html);
}

function compressOversized(file, relative) {
  const input = readFileSync(file);
  if (input.length <= LIMIT) return;
  let packed = gzipSync(input, { level: 9 });
  if (packed.length > LIMIT && /\.(?:glb|gltf)$/i.test(file)) {
    const optimized = `${file}.optimized${path.extname(file)}`;
    for (const attempt of [{ textureSize: '2048', simplify: 'false' }, { textureSize: '1024', simplify: 'false' }, { textureSize: '512', ratio: '0.35' }]) {
      const simplifyArgs = attempt.ratio ? ['--simplify-ratio', attempt.ratio] : ['--simplify', attempt.simplify];
      execFileSync(NPX, [...NPX_PREFIX, '--yes', '@gltf-transform/cli', 'optimize', file, optimized, '--compress', 'quantize', ...simplifyArgs, '--texture-compress', 'auto', '--texture-size', attempt.textureSize], { stdio: 'ignore' });
      packed = gzipSync(readFileSync(optimized), { level: 9 });
      rmSync(optimized, { force: true });
      console.log(`GLB ${relative}: ${attempt.textureSize}px, simplify ${attempt.ratio || attempt.simplify} → ${(packed.length / 1048576).toFixed(1)} MiB`);
      if (packed.length <= LIMIT) break;
    }
  }
  if (packed.length > LIMIT) {
    const chunkDirectory = path.dirname(file);
    const basename = path.basename(file);
    const chunks = [];
    for (let offset = 0, index = 1; offset < input.length; offset += 20 * 1024 * 1024, index++) {
      const chunkName = `${basename}.part${index}`;
      const chunkPath = path.join(chunkDirectory, chunkName);
      writeFileSync(chunkPath, input.subarray(offset, Math.min(offset + 20 * 1024 * 1024, input.length)));
      chunks.push(chunkName);
    }
    const gameRoot = path.join(out, relative.split('/')[0]);
    // claim() on activate so the SW controls even the first visit; the boot script waits for __swReady before Unity loads
    writeFileSync(path.join(gameRoot, 'sw.js'), `self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));\nself.addEventListener('fetch', event => {\n  const path = new URL(event.request.url).pathname;\n  if (!path.endsWith('/${basename}')) return;\n  event.respondWith((async () => {\n    const parts = ${JSON.stringify(chunks)};\n    const buffers = await Promise.all(parts.map(part => fetch(new URL(part, event.request.url)).then(response => {\n      if (!response.ok) throw new Error('Missing asset chunk: ' + part);\n      return response.arrayBuffer();\n    })));\n    return new Response(new Blob(buffers), { headers: { 'Content-Type': 'application/octet-stream' } });\n  })());\n});\n`);
    const indexPath = path.join(gameRoot, 'index.html');
    if (existsSync(indexPath)) {
      let html = readFileSync(indexPath, 'utf8');
      if (!html.includes('__swReady')) html = html.replace(/<head[^>]*>/i, (m) => m + `<script>window.__swReady = ('serviceWorker' in navigator) ? navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch(() => {}) : Promise.resolve();</script>`);
      // gate Unity's boot on the worker being ready (template variants: inline boot or src= loader tag)
      html = html.replace(/createUnityInstance\(canvas, config, \(progress\) => \{/, 'window.__swReady.then(() => createUnityInstance(canvas, config, (progress) => {');
      html = html.replace(/\}\)\.then\(\(unityInstance\) => \{/, '})).then((unityInstance) => {');
      writeFileSync(indexPath, html);
    }
    rmSync(file, { force: true });   // the chunked parts + service worker replace the original; keeping it fails the 25 MiB asset limit
    return;
  }
  writeFileSync(file, packed);
  headers[`/${relative}`] = { 'Content-Encoding': 'gzip' };
}

function prepare(game) {
  const destination = path.join(out, game.id);
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });
  if (game.single_file) {
    cpSync(game.single_file, path.join(destination, 'index.html'));
  } else {
    const source = sourceFor(game);
    copyFiltered(source, destination, game.raw);
    fixAssetCase(destination);
    stageNodeModules(source, destination);
  }

  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else {
        const relative = path.relative(destination, file).replaceAll(path.sep, '/');
        externalizeDataUris(file);
        const bytes = statSync(file).size;
        files.push({ relative, bytes });
        compressOversized(file, `${game.id}/${relative}`);
      }
    }
  };
  walk(destination);
  const headerPath = path.join(destination, '_headers');
  const lines = Object.entries(headers).filter(([route]) => route.startsWith(`/${game.id}/`)).map(([route, values]) => `${route}\n  ${Object.entries(values).map(([key, value]) => `${key}: ${value}`).join('\n  ')}`);
  if (lines.length) writeFileSync(headerPath, lines.join('\n') + '\n');
  return { files: files.length, bytes: files.reduce((sum, file) => sum + file.bytes, 0), compressedBytes: files.reduce((sum, file) => { const staged = path.join(destination, file.relative); return sum + (existsSync(staged) ? statSync(staged).size : 0); }, 0) };
}

const only = process.argv.find((arg) => arg.startsWith('--only='))?.split('=')[1]?.split(',');
const allTargets = games.filter((game) => game.kind.startsWith('web') && !['nulight', 'frostline', 'noir-last-stand', 'nu-light-labs'].includes(game.id));
const targets = only ? allTargets.filter((game) => only.includes(game.id)) : allTargets;
const manifest = {
  'noir-last-stand': { url: 'https://spooky-waifu-last-stand.aoxmetatron.workers.dev/' },
};
if (!only) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const game of allTargets) {
  if (targets.includes(game)) {
    const result = prepare(game);
    manifest[game.id] = { url: `https://sage-${game.id}.aoxmetatron.workers.dev/`, ...result };
    console.log(`${game.id}: ${result.files} files, ${(result.bytes / 1048576).toFixed(1)} MiB source, ${(result.compressedBytes / 1048576).toFixed(1)} MiB staged`);
  } else {
    manifest[game.id] = { url: `https://sage-${game.id}.aoxmetatron.workers.dev/` };
  }
}
writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Prepared ${targets.length} hosted games.`);

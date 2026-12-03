import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const NPX = process.platform === 'win32' ? process.execPath : 'npx';
const NPX_PREFIX = process.platform === 'win32' ? [path.join(process.env.APPDATA || '', 'npm/node_modules/npm/bin/npx-cli.js')] : [];
const manifestPath = path.join(root, 'hosting', 'manifest.json');
const resultsPath = path.join(root, 'hosting', 'results.json');
const configPath = path.join(root, 'cloudflare.config.ts');
const originalConfig = readFileSync(configPath, 'utf8');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : Object.fromEntries(readdirSync(path.join(root, 'hosting'), { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== 'assets').map((entry) => [entry.name, { url: `https://sage-${entry.name}.aoxmetatron.workers.dev/` }]));
const only = process.argv.find((arg) => arg.startsWith('--only='))?.split('=')[1]?.split(',');
const skip = process.argv.find((arg) => arg.startsWith('--skip='))?.split('=')[1]?.split(',') || [];
const dryRun = process.argv.includes('--dry-run');
const ids = Object.keys(manifest).filter((id) => !['noir-last-stand'].includes(id) && (!only || only.includes(id)) && !skip.includes(id));
const results = only && existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, 'utf8')) : {};

try {
for (const id of ids) {
  const directory = path.join(root, 'hosting', id);
  if (!existsSync(directory)) throw new Error(`Missing prepared deployment for ${id}`);
  const worker = `sage-${id}`;
  try {
    writeFileSync(configPath, originalConfig.replace(/name: "[^"]+"/, `name: "${worker}"`));
    rmSync(path.join(root, '.cloudflare', 'output'), { recursive: true, force: true });
    console.log(`DEPLOY ${id} → ${worker}`);
    const args = ['cf', 'deploy', path.relative(root, directory)];
    if (dryRun) args.push('--dry-run');
    const result = spawnSync(NPX, [...NPX_PREFIX, ...args], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    const output = `${result.stdout || ''}\n${result.stderr || ''}`;
    if (result.status !== 0) throw new Error(output || result.error?.message || `Deployment exited ${result.status}`);
    process.stdout.write(output);
    const url = output.match(/https:\/\/[^\s]+workers\.dev\/?/)?.[0];
    if (!url && !dryRun) throw new Error('Deployment returned no workers.dev URL');
    results[id] = { worker, url: url || `https://${worker}.aoxmetatron.workers.dev/`, status: dryRun ? 'dry-run' : 'deployed' };
    if (!dryRun) {
      const response = await fetch(results[id].url, { signal: AbortSignal.timeout(30000) });
      results[id].httpStatus = response.status;
      if (!response.ok) throw new Error(`Live check returned HTTP ${response.status}`);
    }
    writeFileSync(resultsPath, JSON.stringify(results, null, 2));
  } catch (error) {
    results[id] = { worker, status: 'failed', error: String(error.message || error) };
    writeFileSync(resultsPath, JSON.stringify(results, null, 2));
    console.error(`FAILED ${id}: ${results[id].error}`);
  }
}

const failed = ids.map((id) => results[id]).filter((result) => result?.status === 'failed');
console.log(JSON.stringify({ attempted: ids.length, failed: failed.length, resultsPath }, null, 2));
if (failed.length) process.exitCode = 1;
} finally {
  writeFileSync(configPath, originalConfig);
}

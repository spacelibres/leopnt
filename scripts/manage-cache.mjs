import {cpSync, existsSync, lstatSync, mkdirSync, renameSync, rmSync} from 'node:fs';
import {join} from 'node:path';

const mode = process.argv[2];
const cache = '.cache';
const backup = '.cache.release-link';

if (mode === 'hide') {
  rmSync(backup, {recursive: true, force: true});
  if (existsSync(cache) && lstatSync(cache).isSymbolicLink()) {
    renameSync(cache, backup);
    mkdirSync(cache, {recursive: true});
    const webhook = join(backup, 'webhook');
    if (existsSync(webhook)) cpSync(webhook, join(cache, 'webhook'), {recursive: true});
    console.log('Temporarily detached .cache symlink for Next.js build');
  }
} else if (mode === 'restore') {
  if (existsSync(backup)) {
    rmSync(cache, {recursive: true, force: true});
    renameSync(backup, cache);
    console.log('Restored .cache symlink after Next.js build');
  }
} else {
  console.error('Usage: node scripts/manage-cache.mjs hide|restore');
  process.exitCode = 1;
}

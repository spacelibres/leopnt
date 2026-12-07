import {existsSync, lstatSync, renameSync, rmSync} from 'node:fs';

const mode = process.argv[2];
const cache = '.cache';
const backup = '.cache.release-link';

if (mode === 'hide') {
  rmSync(backup, {recursive: true, force: true});
  if (existsSync(cache) && lstatSync(cache).isSymbolicLink()) {
    renameSync(cache, backup);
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

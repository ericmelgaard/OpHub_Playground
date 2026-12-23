#!/usr/bin/env node
// Keeps docs/build-guide.md a copy of the shared WAND build guide.
//   node scripts/build-guide.mjs sync    copy the current guide here
//   node scripts/build-guide.mjs check   fail when the copy was edited here, or the guide moved on
// The guide is read from its GitHub main branch as last fetched, never from unsaved edits. Where
// there's no clone of it (the deploy), only the edited-here half can be checked.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE = process.env.BUILD_GUIDE_DIR || path.resolve(ROOT, '../wand-build-guide');
const COPY = path.join(ROOT, 'docs/build-guide.md');
const MANIFEST = path.join(ROOT, 'docs/build-guide.json');

const unix = (text) => text.replaceAll('\r\n', '\n');
const hash = (text) => createHash('sha256').update(unix(text)).digest('hex').slice(0, 16);
const git = (...args) =>
  execFileSync('git', ['-C', SOURCE, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** The guide as it is now, or null without a clone */
function guide() {
  if (!fs.existsSync(path.join(SOURCE, '.git'))) return null;
  try {
    git('fetch', '--quiet', 'origin', 'main');
  } catch {
    console.log("Couldn't reach GitHub: comparing with the guide as last fetched.");
  }
  return {
    commit: git('rev-parse', '--short=10', 'origin/main').trim(),
    text: unix(git('show', 'origin/main:GUIDE.md')),
  };
}

const now = guide();
if (process.argv[2] === 'sync') {
  if (!now) throw new Error(`No wand-build-guide clone at ${SOURCE}`);
  fs.writeFileSync(COPY, now.text);
  fs.writeFileSync(MANIFEST, `${JSON.stringify({ commit: now.commit, hash: hash(now.text) }, null, 2)}\n`);
  console.log(`In step with the build guide ${now.commit}.`);
} else if (process.argv[2] === 'check') {
  const saved = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  if (hash(fs.readFileSync(COPY, 'utf8')) !== saved.hash) {
    console.log('docs/build-guide.md was edited here. Change it in wand-build-guide, then: npm run guide:sync');
    process.exit(1);
  }
  if (now && hash(now.text) !== saved.hash) {
    console.log('The shared build guide changed. Run: npm run guide:sync');
    process.exit(1);
  }
  console.log(now ? `In step with the build guide ${now.commit}.` : `The copy is unedited (guide ${saved.commit}); no clone to compare with.`);
} else throw new Error('Usage: node scripts/build-guide.mjs sync|check');

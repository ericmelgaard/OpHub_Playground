#!/usr/bin/env node
// Fails when a close button is under 48px (CLAUDE.md, Made for tablets). `CloseButton` always passes.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../src');
const bad = [];
let seen = 0;

for (const name of fs.readdirSync(ROOT, { recursive: true })) {
  if (!name.endsWith('.tsx')) continue;
  const text = fs.readFileSync(path.join(ROOT, name), 'utf8');
  const at = (index) => `src/${name.replaceAll('\\', '/')}:${text.slice(0, index).split('\n').length}`;

  // A CloseButton's own size can't be changed where it's used
  for (const m of text.matchAll(/<CloseButton\b[^/]*\/>/g)) {
    seen++;
    if (/\b(h|w|size|p)-\d/.test(m[0])) bad.push(at(m.index));
  }
  for (const m of text.matchAll(/aria-label="Close"/g)) {
    seen++;
    const start = Math.max(text.lastIndexOf('<Button', m.index), text.lastIndexOf('<button', m.index));
    // The opening tag ends at the first ">" that isn't an arrow function's
    const tag = text.slice(start).match(/^[\s\S]*?[^=]>/)?.[0] ?? '';
    const sizes = [...tag.matchAll(/(?<![\w-])(h|w)-(\d+)\b/g)].map((s) => Number(s[2]));
    const byDefault = tag.startsWith('<Button') && /size="icon"/.test(tag);
    if (sizes.some((s) => s < 12) || (!byDefault && sizes.length < 2)) bad.push(at(m.index));
  }
}

if (bad.length) {
  console.log(`Close buttons under 48px. Use CloseButton:\n${bad.join('\n')}`);
  process.exit(1);
}
console.log(`All ${seen} close buttons are at least 48px.`);

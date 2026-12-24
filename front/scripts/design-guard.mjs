#!/usr/bin/env node
// Design guard: keeps the frontend from drifting further away from the design system.
//  1. Tailwind 3 utilities removed in Tailwind 4 (bg-opacity-*, flex-shrink-*...) are silently
//     ignored: use the Tailwind 4 form (bg-black/50, shrink-0...).
//  2. Hard-coded hex colours in classes (`text-[#0f1c35]`) may only go down: use the `c2p-*`
//     tokens or the components of `src/components/ui` instead. Lower HEX_BASELINE when it drops.
//  3. Images in public/images must stay under 1 MB (convert to WebP, resize to display size).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const frontRoot = resolve(new URL('..', import.meta.url).pathname);
const HEX_BASELINE = 1023;
const MAX_IMAGE_BYTES = 1024 * 1024;
// Kept on purpose: possibly referenced by production content, see docs before removing.
const IMAGE_ALLOWLIST = new Set(['public/images/home/acceuil.png']);
const REMOVED_TAILWIND3_UTILITIES = {
  'bg-opacity-': 'bg-<couleur>/<opacite>',
  'text-opacity-': 'text-<couleur>/<opacite>',
  'border-opacity-': 'border-<couleur>/<opacite>',
  'divide-opacity-': 'divide-<couleur>/<opacite>',
  'ring-opacity-': 'ring-<couleur>/<opacite>',
  'placeholder-opacity-': 'placeholder-<couleur>/<opacite>',
  'flex-shrink-': 'shrink-*',
  'flex-grow-': 'grow-*',
  'overflow-ellipsis': 'text-ellipsis',
  'decoration-slice': 'box-decoration-slice',
  'decoration-clone': 'box-decoration-clone',
};

function walk(directory, accept) {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return walk(path, accept);
    return accept(path) ? [path] : [];
  });
}

const failures = [];
const sources = walk(join(frontRoot, 'src'), (path) => /\.(ts|tsx)$/.test(path) && !path.endsWith('.d.ts'));
const removedUtility = new RegExp(
  `(?<![\\w-])(?:[a-z-]+:)*(${Object.keys(REMOVED_TAILWIND3_UTILITIES).join('|')})[\\w-]*`,
  'g',
);
let hexCount = 0;

for (const file of sources) {
  const content = readFileSync(file, 'utf8');
  const rel = relative(frontRoot, file);
  hexCount += (content.match(/\[#[0-9A-Fa-f]{3,8}\]/g) ?? []).length;
  content.split('\n').forEach((line, index) => {
    for (const match of line.matchAll(removedUtility)) {
      failures.push(`${rel}:${index + 1} utilitaire Tailwind 3 ignore par Tailwind 4: "${match[0]}" (ecrire ${REMOVED_TAILWIND3_UTILITIES[match[1]]})`);
    }
  });
}

if (hexCount > HEX_BASELINE) {
  failures.push(`Couleurs hexadecimales en dur: ${hexCount} > ${HEX_BASELINE}. Utiliser les jetons c2p-* ou src/components/ui.`);
}

for (const image of walk(join(frontRoot, 'public/images'), () => true)) {
  const rel = relative(frontRoot, image);
  const size = statSync(image).size;
  if (size > MAX_IMAGE_BYTES && !IMAGE_ALLOWLIST.has(rel)) {
    failures.push(`${rel}: ${(size / 1048576).toFixed(1)} Mo > 1 Mo (convertir en WebP et redimensionner).`);
  }
}

console.log(JSON.stringify({ ok: failures.length === 0, hexCount, hexBaseline: HEX_BASELINE, failures }, null, 2));
if (failures.length > 0) process.exitCode = 1;

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function walkRel(subDir, extList) {
  const base = path.join(ROOT, subDir);
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (extList.some((ext) => entry.name.endsWith(ext))) {
        out.push('./' + path.relative(ROOT, full).replace(/\\/g, '/'));
      }
    }
  };
  walk(base);
  return out;
}

test('TST-03: sw.js precaches 100% of app CSS, JS, and icon assets and all listed files exist', () => {
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const listed = [...swSrc.matchAll(/['"](\.\/[^'"]*)['"]/g)].map((m) => m[1]);
  const assetSet = new Set(listed);

  // Every listed asset must exist on disk
  for (const rel of assetSet) {
    if (rel === './') continue;
    const abs = path.join(ROOT, rel.slice(2));
    assert.ok(fs.existsSync(abs), `SW precache references missing file: ${rel}`);
  }

  // Every actual CSS, JS, and icon file must be precached
  const realAssets = [
    ...walkRel('css', ['.css']),
    ...walkRel('js', ['.js']),
    ...walkRel('icons', ['.svg', '.png']),
  ];
  const uncached = realAssets.filter((rel) => !assetSet.has(rel));
  assert.deepEqual(uncached, [], `App files missing from sw.js precache: ${uncached.join(', ')}`);
});

test('TST-03: manifest.webmanifest is valid Android-installable PWA manifest and all icons exist', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.short_name);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const has192 = manifest.icons.some((i) => i.sizes === '192x192');
  const has512 = manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any');
  const hasMaskable = manifest.icons.some((i) => i.purpose === 'maskable');
  assert.ok(has192 && has512 && hasMaskable, 'Manifest must include 192, 512, and maskable icons');

  for (const ic of manifest.icons) {
    const abs = path.join(ROOT, ic.src.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(abs), `Manifest icon missing: ${ic.src}`);
    assert.ok(fs.statSync(abs).size > 500, `Manifest icon suspiciously small: ${ic.src}`);
  }
});

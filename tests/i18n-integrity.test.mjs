import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getDictionaries } from '../js/i18n.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function extractVars(str) {
  if (typeof str !== 'string') return [];
  return [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

function listJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listJsFiles(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('TST-01: EN and AR dictionaries have 100% key parity and matching placeholders', () => {
  const dict = getDictionaries();
  const enKeys = Object.keys(dict.en).sort();
  const arKeys = Object.keys(dict.ar).sort();

  const missingInAr = enKeys.filter((k) => !Object.prototype.hasOwnProperty.call(dict.ar, k));
  const missingInEn = arKeys.filter((k) => !Object.prototype.hasOwnProperty.call(dict.en, k));

  assert.deepEqual(missingInAr, [], `Keys missing in Arabic dictionary: ${missingInAr.join(', ')}`);
  assert.deepEqual(missingInEn, [], `Keys missing in English dictionary: ${missingInEn.join(', ')}`);

  for (const k of enKeys) {
    const enVal = dict.en[k];
    const arVal = dict.ar[k];
    assert.equal(typeof enVal, typeof arVal, `Type mismatch for key "${k}"`);
    if (typeof enVal === 'string') {
      assert.ok(arVal.trim().length > 0, `Empty Arabic translation for "${k}"`);
      assert.deepEqual(
        extractVars(enVal),
        extractVars(arVal),
        `Placeholder mismatch for key "${k}": EN=${enVal} vs AR=${arVal}`
      );
    } else if (Array.isArray(enVal)) {
      assert.equal(enVal.length, arVal.length, `Array length mismatch for "${k}"`);
    }
  }
});

test('TST-01: Every static t("key") reference in js/ resolves to a defined i18n key', () => {
  const dict = getDictionaries();
  const files = listJsFiles(path.join(ROOT, 'js'));
  const undefinedRefs = [];

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const matches = src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_]+)['"]/g);
    for (const m of matches) {
      const key = m[1];
      if (!Object.prototype.hasOwnProperty.call(dict.en, key)) {
        undefinedRefs.push(`${path.relative(ROOT, file)} -> t('${key}')`);
      }
    }
  }

  assert.deepEqual(undefinedRefs, [], `Undefined i18n keys found: ${undefinedRefs.join(', ')}`);
});

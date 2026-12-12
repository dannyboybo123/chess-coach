import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync(new URL('../../site/index.html', import.meta.url), 'utf8');

test('the page loads nothing from a CDN (his home connection could not reach jsDelivr on 12 Dec)', () => {
  assert.ok(!/https?:\/\/cdn\./.test(html), 'index.html still points at a CDN');
});

test('every library file the page maps to exists on the site', () => {
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  for (const target of Object.values(map)) assert.ok(existsSync(new URL(`../../site/${target}`, import.meta.url)), target);
  for (const css of html.matchAll(/href="(vendor\/[^"]+\.css)"/g)) assert.ok(existsSync(new URL(`../../site/${css[1]}`, import.meta.url)), css[1]);
});

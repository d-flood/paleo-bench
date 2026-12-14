import { canvasId, folioManifest } from '../src/lib/iiif.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compareLines } from '../src/lib/align.ts';
import { lineAt, lineRegions } from '../src/lib/regions.ts';

test('score equivalent Greek forms as matches', () => {
  const { lines } = compareLines('Στίχος, ϗ ϛ\nαγαπη', 'στιχοσ και στ\nαγαπι');
  assert.deepEqual(
    lines.map((line) => line.changes),
    [0, 1]
  );
  assert.deepEqual(lines[1].parts.at(-1), { type: 'sub', pred: 'ι', gt: 'η' });
});

test('align merged lines without counting column headings', () => {
  const result = compareLines('Column 1\nα β\n\nColumn 2\nγ δ', 'α β γ δ');
  assert.equal(result.approximate, true);
  assert.equal(result.columnBreak, 1);
  assert.deepEqual(
    result.lines.map((line) => line.changes),
    [0, 0]
  );
});

test('map each reference line to its own tappable region on the correct page', () => {
  const read = (path) =>
    JSON.parse(
      readFileSync(new URL('../static/site-data/' + path + '.json', import.meta.url), 'utf8')
    );
  for (const sample of read('summary').samples) {
    const key = sample.ms + ' ' + sample.folio;
    const page = { x: sample.side === 'recto' ? 1200 : 0, y: 0, width: 1200, height: 1900 };
    const regions = lineRegions(key, page);
    const { gt } = read('folio/' + sample.id);
    const { lines } = compareLines(gt, gt);
    assert.equal(regions.length, lines.length, key);
    regions.forEach(({ x, y, width, height, rise }, i) => {
      assert.ok(x >= page.x && x + width <= page.x + page.width, key);
      for (const t of [0.05, 0.5, 0.95]) {
        assert.equal(
          lineAt(regions, { x: x + width * t, y: y + height / 2 + rise * (t - 0.5) }),
          i,
          key
        );
      }
    });
    assert.equal(lineAt(regions, { x: 0, y: 0 }), -1);
  }
});

test('create one ordered manifest with distinct canvases for the shared microfilm scan', async (t) => {
  const { samples } = JSON.parse(
    readFileSync(new URL('../static/site-data/summary.json', import.meta.url), 'utf8')
  );
  const fetch = t.mock.method(globalThis, 'fetch', async (url) =>
    Response.json({
      id: url.replace('/info.json', '/resolved'),
      type: 'ImageService3',
      profile: 'level0',
      width: 2048,
      height: 3072,
      sizes: [
        { width: 128, height: 192 },
        { width: 256, height: 384 }
      ]
    })
  );
  const manifest = await folioManifest(samples);
  assert.equal(manifest.type, 'Manifest');
  assert.equal(fetch.mock.callCount(), new Set(samples.map((s) => s.image)).size);
  assert.equal(new Set(manifest.items.map((c) => c.id)).size, samples.length);
  for (const [i, canvas] of manifest.items.entries()) {
    const annotation = canvas.items[0].items[0];
    assert.equal(canvas.id, canvasId(samples[i]));
    assert.equal(annotation.target, canvas.id);
    assert.equal(annotation.body.service[0].id + '/info.json', samples[i].image);
    assert.match(canvas.thumbnail[0].id, /resolved\/0,0,2048,3072\/256,384\/0\/default.jpg$/);
  }
});

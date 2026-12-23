import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const route = '/guides/compare-jsonl-files';

test('both Mac help URLs lead to a section of the same canonical guide', () => {
  for (const prefix of ['dist/', '']) {
    const html = read(prefix + route.slice(1) + '.html');
    assert.ok(html.includes('rel="canonical" href="https://jsonlviewer.app' + route + '"'));
    for (const section of ['match-by', 'outcome']) {
      const url = new URL('https://jsonlviewer.app' + route + '?ref=mac_app#' + section);
      assert.equal(url.searchParams.get('ref'), 'mac_app');
      assert.equal(html.split('id="' + url.hash.slice(1) + '"').length, 2);
    }
    assert.ok(!html.includes('?ref=mac_app'));
  }
});

test('the downloadable run pair reproduces the worked comparison', () => {
  const [a,b] = ['run-a.jsonl', 'run-b.jsonl'].map(name => {
    const contents = read('dist/samples/' + name);
    assert.equal(contents, read('public/samples/' + name));
    assert.ok(read('dist' + route + '.html').includes('download="' + name + '"'));
    const rows = contents.trim().split('\n').map(line => JSON.parse(line));
    assert.equal(rows.length,5);
    assert.equal(rows.filter(row => row.result === 'Pass').length,4);
    return rows;
  });
  assert.ok(a.every((row,i) => row.custom_id !== b[i].custom_id));
  assert.deepEqual([a[0].custom_id,a[0].status,b[2].custom_id,b[2].status],['checkout',200,'checkout',503]);
  assert.deepEqual([a[2].custom_id,a[2].status,b[0].custom_id,b[0].status],['refund',429,'refund',200]);
  assert.deepEqual(b.filter(row => row.custom_id === 'address'),[]);
  assert.deepEqual(b.flatMap((row,i) => row.custom_id === 'coupon' ? [i+1] : []),[2,5]);
  assert.deepEqual(a[4],b[3]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { observeActions, trafficSource } from '../src/analytics.js';

test('traffic sources are fixed labels even with a sensitive URL', () => {
  for (const [url, query, expected] of [
    ['', '', 'direct_or_unknown'],
    ['https://www.producthunt.com/posts/example?private', '', 'product_hunt'],
    ['https://jsonlviewer.app/secret', '', 'internal'],
    ['https://notproducthunt.com/secret', '', 'other'],
    ['https://producthunt.com.evil.example', '', 'other'],
    ['', '?ref=producthunt', 'product_hunt'],
    ['', '?ref=producthunt&utm_source=producthunt', 'product_hunt'],
    ['', '?ref=producthunt&private=value', 'product_hunt'],
    ['', '?utm_source=ProductHunt', 'product_hunt'],
    ['invalid', '?ref=other', 'direct_or_unknown'],
  ]) assert.equal(trafficSource(url, query), expected);
});

test('each store link has the right placement across both builds', () => {
  for (const name of readdirSync('dist').filter(name => name.endsWith('.html'))) {
    for (const prefix of ['', 'dist/']) {
      const html = readFileSync(prefix + name, 'utf8');
      const placements = [...html.matchAll(/<a\b[^>]*href="https:\/\/apps\.apple\.com\/[^"]*"[^>]*>/g)]
        .map(([link]) => link.match(/data-store="([^"]+)"/)?.[1]);
      const body = name === 'index.html' ? ['hero'] : name === 'changelog.html' ? ['changelog'] : [];
      assert.deepEqual(placements, ['header', ...body, 'footer'], prefix + name);
    }
  }
});

test('a passive visit counts once even on a page without the demo', () => {
  const doc = { getElementById: () => null, addEventListener() {} };
  const events = [];
  observeActions(doc, (event, props) => events.push([event, props]));
  assert.deepEqual(events, [['website.page_viewed', {}]]);
});

test('prerendering alone does not count as a page view', () => {
  const doc = Object.assign(new EventTarget(), { getElementById: () => null, prerendering: true });
  const events = [];
  observeActions(doc, event => events.push(event));
  assert.deepEqual(events, []);
  doc.prerendering = false;
  doc.dispatchEvent(new Event('prerenderingchange'));
  doc.dispatchEvent(new Event('prerenderingchange'));
  assert.deepEqual(events, ['website.page_viewed']);
});

test('store clicks are distinct from page views, demo intent and deduplicated feature use', () => {
  const handlers = () => ({ addEventListener(name, fn) { this[name] = fn; } });
  const doc = handlers(), demo = handlers(), search = handlers(), level = handlers(), hint = handlers();
  doc.getElementById = () => demo;
  demo.querySelector = s => ({ 'input[type="search"]': search, select: level, '.demo-hint button': hint })[s];
  const events = [];
  observeActions(doc, (event, props) => events.push([event, props]));
  const click = (store, href, button = 0) => doc[button ? 'auxclick' : 'click']({
    type: button ? 'auxclick' : 'click', button, target: { closest: () => ({ dataset: { store }, getAttribute: () => href }) },
  });
  assert.deepEqual(events, [['website.page_viewed', {}]]);
  click(undefined, '#demo');
  click('hero');
  click('private', 'secret');
  click('header', '', 2);
  for (const value of ['', '   ', 's', 'secret', '']) {
    search.value = value;
    search.input();
  }
  for (const value of ['', 'ERROR', 'DEBUG']) {
    level.value = value;
    level.change();
  }
  hint.click();
  hint.click();
  for (const open of [false, true, true]) demo.toggle({ target: { matches: () => open } });
  for (const state of ['true', 'false', 'false']) demo.click({ target: { closest: () => ({ getAttribute: () => state }) } });
  click('footer', '', 1);
  assert.deepEqual(events, [
    ['website.page_viewed', {}],
    ['website.demo_clicked', {}],
    ['website.app_store_clicked', { placement: 'hero', demo_used: false }],
    ...['search', 'filter', 'example', 'expand_row', 'switch_file'].map(action => ['website.demo_used', { action }]),
    ['website.app_store_clicked', { placement: 'footer', demo_used: true }],
  ]);
});

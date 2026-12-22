import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';

const read = file => readFileSync(file, 'utf8');
const pages = readdirSync('dist').filter(name => name.endsWith('.html'));
const home = read('dist/index.html');
const site = JSON.parse(read('src/data/site.json'));
const releases = JSON.parse(read('src/data/releases.json')).entries;

test('Worker serves only the generated site and includes existing support paths', () => {
  const config = JSON.parse(read('wrangler.jsonc'));
  assert.equal(config.name, 'jsonl-viewer');
  assert.equal(config.assets.directory, './dist');
  assert.ok(pages.includes('support.html') && pages.includes('privacy.html'));
  assert.ok(pages.includes('404.html'));
  assert.ok(!existsSync('dist/package.json'));
});

test('Local navigation, scripts, images and styles resolve', () => {
  for (const page of pages) {
    const html = read('dist/' + page);
    for (const [, ref] of html.matchAll(/(?:href|src)="(\/[^"]*|#[^"]*)"/g)) {
      if (ref.startsWith('#')) {
        assert.ok(html.includes('id="' + ref.slice(1) + '"'), page + ' ' + ref);
      } else {
        const path = ref === '/' ? '/index.html' : ref;
        assert.ok(existsSync('dist' + path) || existsSync('dist' + path + '.html'), page + ' ' + ref);
      }
    }
  }
});

test('GitHub Pages serves the same interface under /JSONL-Viewer/ and preserves app links', () => {
  const prefix = '/JSONL-Viewer/';
  const { exclude } = parse(read('_config.yml'));
  for (const page of pages) {
    const published = read(page);
    const body = html => html.slice(html.indexOf('<body'));
    const normalized = body(published)
      .replaceAll(prefix + 'public/images/', '/images/')
      .replaceAll(prefix + 'assets/astro/', '/_astro/')
      .replaceAll(prefix, '/')
      .replace(/href="\/(\w+)\.html"/g, 'href="/$1"');
    assert.equal(normalized.trim(), body(read('dist/' + page)).trim(), 'Refresh ' + page + ' with npm run pages:sync');
    for (const [, ref] of published.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      assert.ok(ref.startsWith(prefix), page + ' ' + ref);
      const path = ref.slice(prefix.length) || 'index.html';
      assert.ok(existsSync(path) && !exclude.some(p => path === p || path.startsWith(p + '/')), path);
    }
  }
  for (const file of ['support.html', 'privacy.html']) {
    assert.ok(read('index.html').includes('href="' + prefix + file + '"'));
  }
});

test('Search metadata uses the public host and clean URLs', () => {
  const sitemap = read('dist/sitemap.xml');
  for (const page of pages) {
    const html = read('dist/' + page);
    if (page === '404.html') {
      assert.match(html, /name="robots" content="noindex"/);
      assert.doesNotMatch(html, /rel="canonical"/);
      continue;
    }
    const canonical = 'https://jsonlviewer.app/' + page.replace(/^(index)?\.html$|\.html$/, '');
    assert.ok(html.includes('rel="canonical" href="' + canonical + '"'), page);
    assert.ok(html.includes('property="og:url" content="' + canonical + '"'), page);
    assert.ok(sitemap.includes('<loc>' + canonical + '</loc>'), page);
    assert.equal(html.match(/<h1(?:\s|>)/g)?.length, 1, page);
  }
});

test('GitHub Pages preserves canonical URLs, sharing metadata and indexing rules', () => {
  const metadata = html => html.match(/<(?:link rel="canonical"|meta property="og:(?:url|image)"|meta name="robots")[^>]*>/g);
  for (const page of pages) {
    assert.deepEqual(metadata(read(page)), metadata(read('dist/' + page)), page);
  }
});

test('Pages CMS points to the editable data and all referenced screenshots', () => {
  const cms = parse(read('.pages.yml'));
  function verify(fields, record) {
    for (const field of fields) {
      const value = record[field.name];
      assert.ok(value, field.name);
      if (field.list) assert.ok(Array.isArray(value) && value.length, field.name);
      for (const item of field.list ? value : [value]) {
        if (field.fields) verify(field.fields, item);
        else assert.equal(typeof item, 'string', field.name);
        if (field.type === 'image') {
          assert.ok(item.startsWith(cms.media.output + '/'));
          assert.ok(existsSync('dist' + item), item);
        }
      }
    }
  }
  for (const file of cms.content) verify(file.fields, JSON.parse(read(file.path)));
});

test('Feature screenshots open a shared dialog on the page', () => {
  const html = read('dist/features.html');
  assert.match(html, /<dialog\b[^>]*id="screenshot-preview"/);
  const buttons = [...html.matchAll(/<button\b[^>]*aria-controls="screenshot-preview"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.equal(buttons.length, site.features.length);
  site.features.forEach(({ image }, i) => {
    assert.ok(buttons[i][1].includes('src="' + image + '"'), image);
    assert.ok(!html.includes('href="' + image + '"'), image);
  });
});

test('App Store links, the latest version and fictional demo records are present', () => {
  assert.equal(new URL(site.download).hostname, 'apps.apple.com');
  assert.ok(home.includes('href="' + site.download + '"'));
  assert.ok(home.includes('v' + releases.toSorted((a,b) => b.date.localeCompare(a.date))[0].version));
  assert.ok(home.includes('service_unavailable'));
  assert.ok(home.includes('sync-worker.ndjson'));
  assert.doesNotMatch(home, /type="file"|release is being prepared/);
  const privacy = read('dist/privacy.html');
  assert.match(privacy, /PostHog/);
  assert.match(privacy, /Sentry/);
});

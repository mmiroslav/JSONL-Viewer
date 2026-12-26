import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { guides, routes } from '../src/routes.js';

const read = file => readFileSync(file, 'utf8');
const pages = readdirSync('dist', { recursive: true }).filter(name => name.endsWith('.html'));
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

function localRefs(html) {
  const links = [...html.matchAll(/\b(?:href|src)="([/#][^"]*)"/g)].map(m => m[1]);
  for (const [, set] of html.matchAll(/\bsrcset="([^"]+)"/g)) {
    for (const variant of set.split(',')) links.push(variant.trim().split(/\s+/)[0]);
  }
  return links;
}

test('Local navigation, fragments, sample downloads and responsive images resolve', () => {
  for (const page of pages) {
    for (const ref of localRefs(read('dist/' + page))) {
      const [path, anchor] = ref.split('#');
      const file = path === '/' ? 'index.html' : !path ? page :
        path.includes('.') ? path.slice(1) : path.slice(1) + '.html';
      assert.ok(existsSync('dist/' + file), page + ' ' + ref);
      if (anchor) assert.ok(read('dist/' + file).includes('id="' + anchor + '"'), page + ' ' + ref);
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
      .replaceAll(prefix + 'public/', '/')
      .replaceAll(prefix + 'assets/astro/', '/_astro/')
      .replaceAll(prefix, '/')
      .replace(/href="(\/[\w/-]+)\.html(?=["#])/g, 'href="$1');
    const main = body(read('dist/' + page))
      .replaceAll(site.download.replaceAll('&', '&amp;'), site.listing)
      .replaceAll(site.download, site.listing);
    assert.equal(normalized.trim(), main.trim(), 'Refresh ' + page + ' with npm run pages:sync');
    for (const ref of localRefs(published)) {
      if (ref.startsWith('#')) continue;
      assert.ok(ref.startsWith(prefix), page + ' ' + ref);
      const path = ref.slice(prefix.length).split('#')[0] || 'index.html';
      assert.ok(existsSync(path) && !exclude.some(p => path === p || path.startsWith(p + '/')), path);
      if (path.startsWith('assets/astro/')) {
        assert.equal(read(path), read('dist/_astro/' + path.split('/').pop()));
        assert.doesNotMatch(read(path), /phc_|\$posthog_cookieless|i\.posthog\.com/);
      }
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
    const listed = page !== 'guides/compare-jsonl-files.html';
    assert.equal(sitemap.includes('<loc>' + canonical + '</loc>'), listed, page);
    assert.equal(html.includes('name="robots" content="noindex"'), !listed, page);
    if (listed) assert.doesNotMatch(html, /compare-jsonl-files/);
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

test('Only download buttons on the main site use the Apple website15 campaign', () => {
  const listing = 'https://apps.apple.com/app/id6825844945';
  const campaign = 'https://apps.apple.com/app/apple-store/id6825844945?pt=129328269&ct=website15&mt=8';
  for (const page of pages) {
    for (const [prefix, expected] of [['dist/', campaign], ['', listing]]) {
      const html = read(prefix + page);
      const buttons = [...html.matchAll(/<a\b[^>]*data-store="[^"]+"[^>]*>/g)];
      assert.ok(buttons.length >= 2, prefix + page);
      for (const [button] of buttons) {
        const href = button.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
        assert.equal(href, expected, prefix + page);
      }
      assert.doesNotMatch(html.replace(/<a\b[^>]*data-store="[^"]+"[^>]*>/g, ''), /website15|pt=129328269/);
    }
  }
  assert.doesNotMatch(read('dist/sitemap.xml'), /website15|ref=appstore/);
});

test('App Store links, the latest version and fictional demo records are present', () => {
  assert.equal(new URL(site.download).hostname, 'apps.apple.com');
  assert.ok(home.replaceAll('&amp;', '&').includes('href="' + site.download + '"'));
  assert.ok(home.includes('v' + releases.toSorted((a,b) => b.date.localeCompare(a.date))[0].version));
  assert.ok(home.includes('service_unavailable'));
  assert.ok(home.includes('sync-worker.ndjson'));
  assert.doesNotMatch(home, /type="file"|release is being prepared/);
  const privacy = read('dist/privacy.html');
  assert.match(privacy, /PostHog/);
  assert.match(privacy, /Sentry/);
});

test('Route registry, generated pages, guide navigation and sitemap agree', () => {
  const indexed = pages.filter(p => p !== '404.html' && p !== 'guides/compare-jsonl-files.html');
  const expected = routes.map(({ path }) => path).sort();
  assert.equal(new Set(routes.map(route => route.name)).size, routes.length);
  assert.deepEqual(indexed.map(p => '/' + p.replace(/^(index)?\.html$|\.html$/, '')).sort(), expected);
  const links = [...read('dist/sitemap.xml').matchAll(/<loc>https:\/\/jsonlviewer\.app([^<]+)<\/loc>/g)];
  assert.deepEqual(links.map(match => match[1]).sort(), expected);
  for (const field of [/<title>([^<]+)<\/title>/, /name="description" content="([^"]+)"/]) {
    const values = indexed.map(page => read('dist/' + page).match(field)[1]);
    assert.equal(new Set(values).size, indexed.length);
  }
  for (const { path, feature } of guides) {
    const target = 'href="' + path + '"';
    assert.ok(home.match(/<nav class="reading wrap"[^>]*>.*?<\/nav>/s)[0].includes(target));
    for (const page of ['guides', 'features']) {
      const main = read('dist/' + page + '.html').match(/<main\b.*?<\/main>/s)[0];
      assert.ok(main.includes(target), page + ' ' + target);
    }
    assert.ok(site.features.some(f => f.id === feature));
  }
});

test('Structured facts and breadcrumbs match visible content on both hosts', () => {
  const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
  const origin = 'https://jsonlviewer.app';
  const [web, app] = schema(home)['@graph'];
  assert.equal(web['@type'], 'WebSite');
  assert.equal(web.url, origin + '/');
  assert.equal(web.name, site.product);
  assert.equal(app['@type'], 'SoftwareApplication');
  assert.equal(app.name, web.name);
  assert.equal(app.downloadUrl, site.listing);
  assert.equal(app.offers.url, site.listing);
  assert.equal(app.offers.price, 0);
  assert.equal(app.author.name, site.developer);
  assert.equal(app.operatingSystem, site.requirement);
  const body = home.split('<body')[1];
  for (const fact of [site.product, site.requirement, 'v' + app.softwareVersion, site.developer, 'free developer tool']) {
    assert.ok(body.includes(fact), fact);
  }
  assert.doesNotMatch(JSON.stringify(app), /"(review|aggregateRating|ratingValue)"/i);
  assert.deepEqual(schema(read('index.html')), schema(home));
  const images = new Set();
  for (const guide of guides) {
    const html = read('dist' + guide.path + '.html');
    const data = schema(html);
    assert.deepEqual(schema(read(guide.path.slice(1) + '.html')), data);
    assert.equal(data['@type'], 'BreadcrumbList');
    assert.deepEqual(data.itemListElement.map(item => item.item), ['/', '/guides', guide.path].map(p => origin + p));
    const trail = html.match(/<nav class="crumbs"[^>]*>(.*?)<\/nav>/s)[1];
    data.itemListElement.forEach((item, index) => {
      assert.equal(item.position, index + 1);
      assert.ok(trail.includes(item.name));
    });
    const asset = new URL(html.match(/property="og:image" content="([^"]+)"/)[1]);
    assert.equal(asset.origin, origin);
    assert.ok(existsSync('dist' + asset.pathname));
    images.add(asset.pathname);
  }
  assert.equal(images.size, guides.length);
});

function sample(name) {
  const text = read('dist/samples/' + name);
  assert.equal(text, read('public/samples/' + name));
  assert.ok(text.endsWith('\n'));
  const guide = guides.find(g => g.sample === name);
  const html = read('dist' + guide.path + '.html');
  assert.ok(html.includes('href="/samples/' + name + '" download="' + name + '"'));
  assert.ok(html.replaceAll('&quot;', '"').includes(text.trimEnd()), name);
  return text.trimEnd().split('\n').map(line => JSON.parse(line));
}

test('Reader guide shows the downloadable chat in source order and keeps the right reply', () => {
  const rows = sample('messages.jsonl');
  const html = read('dist/guides/jsonl-file-reader-mac.html');
  assert.match(html, /<h1>JSONL File Reader for Mac<\/h1>/);
  assert.match(html, /Open With → JSONL Viewer/);
  assert.match(html, /<title>JSONL File Reader for Mac · JSONL Viewer<\/title>/);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.flatMap((row, i) => row.thread === 'A17' ? [i + 1] : []), [1, 4]);
  assert.equal(rows[3].delivery.window, '9–11 am');
  const preview = html.split('id="chat-rows"')[1].split('</section>')[0];
  assert.deepEqual([...preview.matchAll(/data-thread="([^"]+)"/g)].map(m => m[1]), rows.map(row => row.thread));
  for (const row of rows) assert.ok(preview.includes(row.message));
  assert.match(preview, /Thursday/);
  assert.match(preview, /9–11 am/);
  assert.doesNotMatch(html, /type="file"/);
});

test('The log and trace examples reproduce the stated lines and nested values', () => {
  const logs = read('src/samples/application.jsonl').trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(logs.flatMap((row, i) => row.error?.code === 'service_unavailable' ? [i + 1] : []), [5]);
  assert.equal(logs[4].request.status, 503);
  assert.equal(logs[4].error.retryable, true);
  assert.match(home, /data-example="service_unavailable"/);

  const checkout = sample('checkout.ndjson');
  const html = read('dist/guides/follow-ndjson-log-mac.html');
  const retry = JSON.parse(html.replaceAll('&quot;', '"').match(/<pre><code>(\{"level":"info","message":"Retry succeeded".*?\})<\/code>/)[1]);
  checkout.push(retry);
  assert.deepEqual(checkout.map(row => row.request.id), ['qa-17', 'qa-17', 'qa-17']);
  assert.deepEqual(checkout.map(row => row.request.status), [undefined, 503, 200]);
  assert.deepEqual(checkout.filter(row => row.level === 'error'), [checkout[1]]);

  const trace = sample('codex.jsonl');
  const commands = trace.filter(event => event.item.type === 'command_execution');
  assert.deepEqual(commands.map(({item}) => [item.id, item.command, item.status, item.exit_code]), [
    ['item_7', 'npm test', 'in_progress', undefined], ['item_7', 'npm test', 'failed', 1],
  ]);
  assert.equal(trace[2].item.type, 'agent_message');
});

test('Homepage presents the Mac GUI and matches its search and sharing metadata', () => {
  const title = 'JSONL Viewer for Mac · Search JSONL and NDJSON without Terminal';
  const description = 'Open JSON Lines and NDJSON files from Finder with a free, read-only JSONL reader for Mac. Search nested fields and follow new entries without Terminal.';
  for (const prefix of ['dist/', '']) {
    const html = read(prefix + 'index.html');
    assert.ok(html.includes('<title>' + title + '</title>'));
    assert.ok(html.includes('name="description" content="' + description + '"'));
    assert.ok(html.includes('property="og:title" content="' + title + '"'));
    assert.ok(html.includes('property="og:description" content="' + description + '"'));
    assert.match(html, /<h1>Search JSONL logs <em>without Terminal<\/em><\/h1>/);
    assert.match(html, /<div class="hero wrap">.*?<p>[^<]*JSONL reader for Mac/s);
    assert.match(html, /href="(?:\/JSONL-Viewer)?\/guides\/jsonl-file-reader-mac(?:\.html)?">Read a sample chat/);
    assert.match(html, /href="#demo">Try a sample log/);
    assert.match(read(prefix + 'privacy.html'), /Try a sample log/);
    const tasks = html.match(/<section id="tasks".*?<\/section>/s)[0];
    for (const tool of ['grep', 'jq', 'tail -f']) assert.ok(tasks.includes('<code>' + tool + '</code>'));
    assert.match(tasks, /guides(?:\.html)?#hidden-error/);
    for (const guide of guides) assert.ok(tasks.includes(guide.path));
  }
});

test('Finder and plain-text steps stay visible while command-line instructions are optional', () => {
  const follow = read('dist/guides/follow-ndjson-log-mac.html');
  const codex = read('dist/guides/inspect-codex-jsonl.html');
  const visible = html => html.replace(/<details\b[^>]*>.*?<\/details>/gs, '');
  for (const html of [follow, codex]) {
    assert.match(visible(html), /Finder.*Open With → JSONL Viewer/s);
    assert.doesNotMatch(html, /<details\b[^>]*\bopen\b/);
    assert.doesNotMatch(visible(html), /printf |\/usr\/bin\/log show|codex exec --json/);
  }
  assert.match(visible(follow), /plain-text editor.*Retry succeeded.*<td>200<\/td>/s);
  assert.match(visible(codex), /command_execution.*<td>failed<\/td><td>1<\/td>.*mask secrets/s);
  assert.match(follow, /printf .*checkout\.ndjson/);
  assert.match(follow, /id="mac-logs".*\/usr\/bin\/log show/s);
  assert.match(codex, /codex exec --json/);
});

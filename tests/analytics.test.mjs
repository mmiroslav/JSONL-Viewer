import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { installAnalytics, observeActions, trafficSource } from '../src/analytics.js';
import { routes } from '../src/routes.js';

test('traffic sources are fixed labels even with a sensitive URL', () => {
  for (const [url, query, expected] of [
    ['', '', 'direct_or_unknown'],
    ['https://www.producthunt.com/posts/example?private', '', 'product_hunt'],
    ['https://jsonlviewer.app/secret', '', 'internal'],
    ['https://notproducthunt.com/secret', '', 'other'],
    ['https://producthunt.com.evil.example', '', 'other'],
    ['', '?ref=producthunt', 'product_hunt'],
    ['', '?ref=mac_app', 'mac_app'],
    ['', '?ref=mac_app_private', 'direct_or_unknown'],
    ['', '?ref=producthunt&utm_source=producthunt', 'product_hunt'],
    ['', '?ref=producthunt&private=value', 'product_hunt'],
    ['', '?utm_source=ProductHunt', 'product_hunt'],
    ['', '?ref=nxgntools', 'nextgen_tools'],
    ['', '?utm_source=NxGnTools', 'nextgen_tools'],
    ['', '?ref=nxgntools.com', 'nextgen_tools'],
    ['', '?utm_source=nextgen_tools', 'nextgen_tools'],
    ['https://nxgntools.com/tools/jsonl-viewer', '', 'nextgen_tools'],
    ['https://www.nxgntools.com/tools/jsonl-viewer?private', '', 'nextgen_tools'],
    ['https://dir.nxgntools.com/', '?ref=unrecognized', 'nextgen_tools'],
    ['https://notnxgntools.com/', '', 'other'],
    ['https://nxgntools.com.evil.example/', '', 'other'],
    ['https://nxgntools.com@evil.example/', '', 'other'],
    ['', '?ref=nxgntools.com.evil.example', 'direct_or_unknown'],
    ['https://producthunt.com/', '?ref=nxgntools&utm_source=producthunt', 'nextgen_tools'],
    ['https://nxgntools.com/', '?ref=producthunt&utm_source=nxgntools', 'product_hunt'],
    ['', '?ref=unrecognized&utm_source=nxgntools', 'nextgen_tools'],
    ['', '?ref=hn', 'hacker_news'],
    ['', '?utm_source=Hacker_News', 'hacker_news'],
    ['', '?ref=news.ycombinator.com', 'hacker_news'],
    ['https://news.ycombinator.com/item?id=123', '', 'hacker_news'],
    ['https://www.ycombinator.com/', '', 'other'],
    ['https://notnews.ycombinator.com/', '', 'other'],
    ['https://news.ycombinator.com.example.org/', '', 'other'],
    ['', '?ref=hackernews.example', 'direct_or_unknown'],
    ['https://news.ycombinator.com/', '?ref=producthunt', 'product_hunt'],
    ['', '?ref=nxgntools&utm_source=hn', 'nextgen_tools'],
    ['https://fileinfo.com/', '', 'fileinfo'],
    ['https://www.fileinfo.com/extension/jsonl', '', 'fileinfo'],
    ['https://notfileinfo.com/', '', 'other'],
    ['https://fileinfo.com.example.org/', '', 'other'],
    ['https://fileinfo.com@other.example/', '', 'other'],
    ['', '?ref=fileinfo.com.example.org', 'direct_or_unknown'],
    ['https://fileinfo.com/', '?ref=producthunt', 'product_hunt'],
    ['', '?ref=FileInfo&utm_source=hn', 'fileinfo'],
    ['', '?ref=saasearch.io', 'saasearch'],
    ['https://saasearch.io/product/jsonlviewer', '?ref=saasearch.io', 'saasearch'],
    ['', '?ref=SaaSearch.io&utm_source=hn', 'saasearch'],
    ['https://saasearch.io/', '?ref=fileinfo', 'fileinfo'],
    ['https://notsaasearch.io/', '', 'other'],
    ['https://saasearch.io.example.org/', '', 'other'],
    ['https://saasearch.io@other.example/', '', 'other'],
    ['', '?ref=saasearch.io.example.org', 'direct_or_unknown'],
    ['invalid', '?ref=other', 'direct_or_unknown'],
  ]) assert.equal(trafficSource(url, query), expected);
});

test('each store link has the right placement across both builds', () => {
  for (const name of readdirSync('dist', { recursive: true }).filter(name => name.endsWith('.html'))) {
    for (const prefix of ['', 'dist/']) {
      const html = readFileSync(prefix + name, 'utf8');
      const placements = [...html.matchAll(/<a\b[^>]*href="https:\/\/apps\.apple\.com\/[^"]*"[^>]*>/g)]
        .map(([link]) => link.match(/data-store="([^"]+)"/)?.[1]);
      const body = name === 'index.html' ? ['hero'] : name === 'changelog.html' ? ['changelog']
        : name.startsWith('guides/') ? ['guide'] : [];
      assert.deepEqual(placements, ['header', ...body, 'footer'], prefix + name);
    }
  }
});

test('the generated mirror stays free of PostHog capture code and shows the policy', () => {
  for (const name of readdirSync('dist', { recursive: true }).filter(name => name.endsWith('.html'))) {
    assert.doesNotMatch(readFileSync(name, 'utf8'), /\$posthog_cookieless|\/i\/v0\/e\/|phc_/);
  }
  const policy = readFileSync('privacy.html', 'utf8');
  assert.match(policy, /changes daily/);
  assert.match(policy, /Do Not Track or Global Privacy Control/);
  assert.doesNotMatch(policy, /only for the current page/);
});

test('a passive visit counts once even on a page without the demo', () => {
  const doc = { getElementById: () => null, addEventListener() {} };
  const events = [];
  observeActions(doc, (event, props) => events.push([event, props]));
  assert.deepEqual(events, [['$pageview', {}]]);
});

test('prerendering alone does not count as a page view', () => {
  const doc = Object.assign(new EventTarget(), { getElementById: () => null, prerendering: true });
  const events = [];
  observeActions(doc, event => events.push(event));
  assert.deepEqual(events, []);
  doc.prerendering = false;
  doc.dispatchEvent(new Event('prerenderingchange'));
  doc.dispatchEvent(new Event('prerenderingchange'));
  assert.deepEqual(events, ['$pageview']);
});

test('store clicks are distinct from page views, demo intent and deduplicated feature use', () => {
  const handlers = () => ({ addEventListener(name, fn) { this[name] = fn; } });
  const doc = handlers(), demo = handlers(), search = handlers(), level = handlers();
  const hints = [handlers(), handlers()];
  doc.getElementById = () => demo;
  demo.querySelector = s => ({ 'input[type="search"]': search, select: level })[s];
  demo.querySelectorAll = s => s === '.demo-hint button' ? hints : [];
  const events = [];
  observeActions(doc, (event, props) => events.push([event, props]));
  const click = (store, href, button = 0) => doc[button ? 'auxclick' : 'click']({
    type: button ? 'auxclick' : 'click', button, target: { closest: () => ({ dataset: { store }, getAttribute: () => href }) },
  });
  assert.deepEqual(events, [['$pageview', {}]]);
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
  hints[1].click();
  hints[0].click();
  demo.toggle?.({ target: { matches: () => true } }); // Automatic expansion from the example.
  assert.ok(!events.some(([, fields]) => fields.action === 'expand_row'));
  for (const open of [true, false, false]) {
    demo.click({ target: { closest: s => s === 'details:not([open]) > summary' && !open ? {} : null } });
  }
  for (const state of ['true', 'false', 'false']) {
    demo.click({ target: { closest: s => s === '[data-file]' ? { getAttribute: () => state } : null } });
  }
  click('footer', '', 1);
  assert.deepEqual(events, [
    ['$pageview', {}],
    ['website.demo_clicked', {}],
    ['website.app_store_clicked', { placement: 'hero', demo_used: false }],
    ...['search', 'filter', 'example', 'expand_row', 'switch_file'].map(action => ['website.demo_used', { action }]),
    ['website.app_store_clicked', { placement: 'footer', demo_used: true }],
  ]);
});

const token = 'phc_local_review_only';
const host = 'https://eu.i.posthog.com';
function browser(path = '/guides/?ref=producthunt&private=SECRET#SECRET') {
  const requests = [];
  const document = Object.assign(new EventTarget(), {
    referrer: 'https://external.example/SECRET',
    getElementById: () => null,
  });
  const win = Object.assign(new EventTarget(), {
    document, navigator: { userAgent: 'Example browser' },
    location: new URL(path, 'https://jsonlviewer.app'),
    crypto, performance,
    fetch: async (url, opts) => requests.push({ url, opts, ...JSON.parse(opts.body) }),
  });
  for (const [object, key] of [[win, 'sessionStorage'], [win, 'localStorage'], [document, 'cookie']]) {
    Object.defineProperty(object, key, {
      get() { assert.fail('Read ' + key); }, set() { assert.fail('Wrote ' + key); },
    });
  }
  return { win, requests };
}

test('capture uses the server cookieless marker and only normalized website fields', () => {
  const { win, requests } = browser();
  installAnalytics(token, host, win);
  const click = Object.assign(new Event('click'), { button: 0 });
  Object.defineProperty(click, 'target', { value: { closest: () => ({ dataset: { store: 'header' } }) } });
  win.document.dispatchEvent(click);
  win.dispatchEvent(new Event('pagehide'));
  win.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(requests.map(r => r.event), ['$pageview', 'website.app_store_clicked', '$pageleave']);
  const id = requests[0].properties.$pageview_id;
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.equal(requests[0].uuid, id);
  for (const { url, opts, api_key, distinct_id, properties: p } of requests) {
    assert.equal(url, host + '/i/v0/e/');
    assert.equal(api_key, token);
    assert.equal(distinct_id, '$posthog_cookieless');
    assert.equal(p.$cookieless_mode, true);
    assert.equal(p.$process_person_profile, false);
    assert.equal(p.$geoip_disable, true);
    assert.equal(p.$host, 'jsonlviewer.app');
    assert.equal(p.$pathname, '/guides');
    assert.equal(p.$current_url, 'https://jsonlviewer.app/guides');
    assert.equal(p.$pageview_id, id);
    assert.equal(p.page, 'guides');
    assert.equal(p.environment, 'website');
    assert.equal(p.source, 'product_hunt');
    assert.equal(p.$utm_source, 'product_hunt');
    assert.equal(p.$raw_user_agent, win.navigator.userAgent);
    assert.doesNotMatch(opts.body, /SECRET|external\.example|\$device_id|\$session_id|\$set|\$ip"/);
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.keepalive, true);
    assert.equal(opts.redirect, 'error');
  }
  assert.equal(requests[1].properties.placement, 'header');
  assert.equal(requests[2].properties.$prev_pageview_id, id);
  assert.ok(requests[2].properties.$prev_pageview_duration >= 0);
});

function verifyReferral(source, cases) {
  for (const [referrer, query, domain, utm] of cases) {
    const { win, requests } = browser('/' + (query || '?ignored=SECRET') + '&private=SECRET#SECRET');
    win.document.referrer = referrer;
    const control = new EventTarget();
    control.value = 'SECRET';
    const demo = Object.assign(new EventTarget(), { querySelector: () => control, querySelectorAll: () => [control] });
    win.document.getElementById = () => demo;
    installAnalytics(token, host, win);
    for (const store of [undefined, 'hero']) {
      const click = Object.assign(new Event('click'), { button: 0 });
      const link = { dataset: { store }, getAttribute: () => '#demo' };
      Object.defineProperty(click, 'target', { value: { closest: () => link } });
      win.document.dispatchEvent(click);
      if (!store) control.dispatchEvent(new Event('input'));
    }
    win.dispatchEvent(new Event('pagehide'));
    assert.deepEqual(requests.map(r => r.event), [
      '$pageview', 'website.demo_clicked', 'website.demo_used', 'website.app_store_clicked', '$pageleave',
    ]);
    for (const { properties: p, opts } of requests) {
      assert.equal(p.source, source);
      assert.equal(p.$referring_domain, domain);
      assert.equal(p.$utm_source, utm);
      assert.equal(p.$current_url, 'https://jsonlviewer.app/');
      assert.equal(p.$cookieless_mode, true);
      assert.doesNotMatch(opts.body, /SECRET|external\.example|ref=|www\.nxgntools|\/tools\//);
    }
  }
}

test('NextGen retains one source across page, demo, store and exit without forwarding URLs', () => {
  verifyReferral('nextgen_tools', [
    ['', '?ref=nxgntools', undefined, 'nextgen_tools'],
    ['https://external.example/SECRET', '?utm_source=NxGnTools', undefined, 'nextgen_tools'],
    ['https://www.nxgntools.com/tools/SECRET', '', 'nxgntools.com', undefined],
    ['https://nxgntools.com/tools/SECRET', '?ref=nxgntools', 'nxgntools.com', undefined],
  ]);
});

test('Hacker News recognizes the tag and host without forwarding thread IDs or private queries', () => {
  verifyReferral('hacker_news', [
    ['', '?ref=hackernews', undefined, 'hacker_news'],
    ['https://external.example/SECRET', '?utm_source=HN', undefined, 'hacker_news'],
    ['https://news.ycombinator.com/item?id=SECRET', '', 'news.ycombinator.com', undefined],
    ['https://news.ycombinator.com/show', '?ref=hackernews', 'news.ycombinator.com', undefined],
  ]);
});

test('both FileInfo Mac links use the plain homepage and share one referring domain', () => {
  for (const referrer of ['https://fileinfo.com/', 'https://fileinfo.com/extension/jsonl',
    'https://fileinfo.com/extension/ndjson', '']) {
    const { win, requests } = browser('/');
    win.document.referrer = referrer;
    installAnalytics(token, host, win);
    assert.equal(requests.length, 1);
    const { event, properties: p, opts } = requests[0];
    assert.equal(event, '$pageview');
    assert.equal(p.source, referrer ? 'fileinfo' : 'direct_or_unknown');
    assert.equal(p.$referring_domain, referrer ? 'fileinfo.com' : undefined);
    assert.equal(p.$utm_source, undefined);
    assert.equal(p.$current_url, 'https://jsonlviewer.app/');
    assert.doesNotMatch(opts.body, /\/extension\/|https:\/\/fileinfo\.com/);
  }
});

test('FileInfo attribution covers demo, store and exit events and optional tags', () => {
  verifyReferral('fileinfo', [
    ['https://fileinfo.com/', '', 'fileinfo.com', undefined],
    ['https://www.fileinfo.com/extension/ndjson?private=SECRET', '', 'fileinfo.com', undefined],
    ['', '?ref=fileinfo', undefined, 'fileinfo'],
    ['', '?utm_source=FileInfo.com', undefined, 'fileinfo'],
    ['https://fileinfo.com/', '?ref=fileinfo', 'fileinfo.com', undefined],
  ]);
});

test('SaaSearch attribution survives a missing referrer or tag across all events', () => {
  verifyReferral('saasearch', [
    ['', '?ref=saasearch.io', undefined, 'saasearch'],
    ['https://saasearch.io/product/jsonlviewer', '?ref=saasearch.io', 'saasearch.io', undefined],
    ['https://www.saasearch.io/product/SECRET', '', 'saasearch.io', undefined],
    ['https://external.example/SECRET', '?utm_source=SaaSearch.io', undefined, 'saasearch'],
  ]);
});

test('Dockyard and toolgrep identify untagged visits by the referring site', () => {
  verifyReferral('dockyard', [
    ['https://favtray.com/mac-apps/app/jsonl-viewer', '', 'favtray.com', undefined],
    ['https://www.favtray.com/SECRET', '?ref=unknown', 'favtray.com', undefined],
    ['', '?ref=dockyard', undefined, 'dockyard'],
    ['', '?ref=favtray.com', undefined, 'dockyard'],
    ['', '?utm_source=FavTray', undefined, 'dockyard'],
  ]);
  verifyReferral('toolgrep', [
    ['https://toolgrep.com/p/jsonl-viewer', '', 'toolgrep.com', undefined],
    ['https://www.toolgrep.com/SECRET', '?utm_source=toolgrep', 'toolgrep.com', undefined],
    ['', '?ref=toolgrep.com', undefined, 'toolgrep'],
    ['', '?ref=toolgrep', undefined, 'toolgrep'],
  ]);
});

test('Mac App Directory recognizes both homepage links and keeps tags separate from referrers', () => {
  const query = '?ref=macapp.directory&utm_source=macapp.directory&utm_medium=referral';
  verifyReferral('mac_app_directory', [
    ['https://macapp.directory/apps/jsonl-viewer', query, 'macapp.directory', undefined],
    ['', query, undefined, 'mac_app_directory'],
    ['https://macapp.directory/', '', 'macapp.directory', undefined],
    ['https://www.macapp.directory/SECRET', '', 'macapp.directory', undefined],
    ['', '?utm_source=MacApp.Directory', undefined, 'mac_app_directory'],
    ['', '?ref=MacAppDirectory', undefined, 'mac_app_directory'],
    ['', '?ref=mac-app-directory', undefined, 'mac_app_directory'],
    ['https://toolgrep.com/', '?ref=macapp.directory&utm_source=dockyard', 'toolgrep.com', 'mac_app_directory'],
  ]);
});

const listingSources = [
  ['ignlab', 'launch.ignlab.net'],
  ['apprater', 'apprater.net'],
  ['develif', 'develif.com'],
  ['curlship', 'curlship.com'],
  ['unloc', 'unloc.tools'],
  ['launchfree', 'launchfree.io'],
  ['techloghub', 'techloghub.com'],
  ['spotmy', 'spotmy.app'],
];

for (const [source, domain] of listingSources) {
  test(source + ' referrals retain the same label across page, demo, store and exit', () => {
    verifyReferral(source, [
      ['https://' + domain + '/SECRET', '', domain, undefined],
      ['https://www.' + domain + '/SECRET', '?ref=unknown', domain, undefined],
      ['', '?ref=' + source, undefined, source],
      ['', '?utm_source=' + domain.toUpperCase(), undefined, source],
    ]);
  });
}

test('directory tags work with a matching, missing or different referring host', () => {
  verifyReferral('curlship', [
    ['https://curlship.com/l/18727', '?ref=curlship', 'curlship.com', undefined],
    ['https://develif.com/', '?ref=curlship&utm_source=spotmy.app', 'develif.com', 'curlship'],
  ]);
  verifyReferral('techloghub', [
    ['', '?ref=techloghub&utm_source=techloghub&utm_content=SECRET', undefined, 'techloghub'],
  ]);
  verifyReferral('unloc', [['', '?utm_source=unloc&utm_medium=directory', undefined, 'unloc']]);
  // An untagged link with rel=noreferrer (currently DevElif) carries no source signal.
  verifyReferral('direct_or_unknown', [['', '', undefined, undefined]]);
});

test('directory lookalikes and unrecognized tags cannot claim a referral', () => {
  const domains = listingSources.map(([, domain]) => domain);
  for (const domain of ['favtray.com', 'toolgrep.com', 'macapp.directory', ...domains]) {
    assert.equal(trafficSource('https://not' + domain + '/', ''), 'other');
    assert.equal(trafficSource('https://' + domain + '.example/', ''), 'other');
    assert.equal(trafficSource('https://' + domain + '@other.example/', ''), 'other');
    assert.equal(trafficSource('', '?ref=' + domain + '.example'), 'direct_or_unknown');
  }
  assert.equal(trafficSource('https://dockyard.com/', ''), 'other');
  assert.equal(trafficSource('https://ignlab.net/', ''), 'other');
  assert.equal(trafficSource('https://other.ignlab.net/', ''), 'other');
  assert.equal(trafficSource('https://favtray.com/', '?ref=saasearch.io'), 'saasearch');
});

test('known search and assistant hosts stay bounded across all events', () => {
  for (const [source, domain] of [
    ['google', 'google.com'], ['google', 'google.co.uk'], ['google', 'google.at'], ['google', 'google.de'],
    ['bing', 'bing.com'], ['chatgpt', 'chatgpt.com'], ['chatgpt', 'chat.openai.com'],
    ['claude', 'claude.ai'], ['perplexity', 'perplexity.ai'], ['copilot', 'copilot.microsoft.com'],
  ]) {
    verifyReferral(source, [
      ['https://' + domain + '/SECRET?q=SECRET', '', domain, undefined],
      ['https://www.' + domain + '/SECRET', '?utm_source=SECRET', domain, undefined],
    ]);
    for (const host of ['not' + domain, domain + '.example', domain + '@other.example', 'private.' + domain]) {
      assert.equal(trafficSource('https://' + host + '/SECRET', ''), 'other', host);
    }
  }
  for (const host of ['mail.google.com', 'docs.google.com', 'openai.com', 'microsoft.com', 'google.example']) {
    assert.equal(trafficSource('https://' + host + '/', ''), 'other', host);
  }
});

test('only allowlisted ChatGPT campaign values override the host, after directory tags', () => {
  verifyReferral('chatgpt', [
    ['', '?utm_source=chatgpt.com&utm_campaign=SECRET', undefined, 'chatgpt'],
    ['', '?utm_source=ChatGPT', undefined, 'chatgpt'],
    ['https://www.google.com/?q=SECRET', '?ref=unknown&utm_source=chat.openai.com', 'google.com', 'chatgpt'],
    ['https://chatgpt.com/c/SECRET', '?utm_source=chatgpt.com', 'chatgpt.com', undefined],
  ]);
  verifyReferral('product_hunt', [
    ['https://chatgpt.com/', '?ref=producthunt&utm_source=chatgpt.com', 'chatgpt.com', 'product_hunt'],
  ]);
  verifyReferral('direct_or_unknown', [
    ['', '?utm_source=chatgpt.com.example', undefined, undefined],
    ['', '?utm_source=https%3A%2F%2Fchatgpt.com%2FSECRET', undefined, undefined],
    ['bad URL SECRET', '?utm_source=SECRET', undefined, undefined],
  ]);
});

test('App Store marketing and support tags identify visits without forwarding URL parameters', () => {
  verifyReferral('appstore', [
    ['', '?ref=appstore', undefined, 'appstore'],
    ['https://www.google.com/SECRET', '?ref=AppStore&utm_source=hn', 'google.com', 'appstore'],
  ]);
  assert.equal(trafficSource('', '?ref=appstore_private'), 'direct_or_unknown');
  assert.equal(trafficSource('', '?utm_source=appstore'), 'direct_or_unknown');
  const { win, requests } = browser('/support?ref=appstore&private=SECRET#SECRET');
  installAnalytics(token, host, win);
  win.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(requests.map(r => r.event), ['$pageview', '$pageleave']);
  for (const { properties, opts } of requests) {
    assert.equal(properties.source, 'appstore');
    assert.equal(properties.$utm_source, 'appstore');
    assert.equal(properties.page, 'support');
    assert.equal(properties.$current_url, 'https://jsonlviewer.app/support');
    assert.doesNotMatch(opts.body, /SECRET|ref=|website15|pt=|ct=/);
  }
});

test('comparison help accepts only the fixed app ref and keeps both topic URLs clean', () => {
  for (const fragment of ['match-by', 'outcome']) {
    const { win, requests } = browser('/guides/compare-jsonl-files?ref=mac_app&private=SECRET#' + fragment);
    installAnalytics(token, host, win);
    const page = requests.find(request => request.event === '$pageview');
    assert.equal(page.properties.source, 'mac_app');
    assert.equal(page.properties.page, 'compare_jsonl');
    assert.equal(page.properties.$current_url, 'https://jsonlviewer.app/guides/compare-jsonl-files');
    assert.doesNotMatch(page.opts.body, /SECRET|ref=mac_app|#outcome|#match-by/);
  }
});

test('registered guides retain their page and clean URL through store clicks and exits', () => {
  for (const [path, name] of [
    ['/guides/follow-ndjson-log-mac', 'follow_ndjson'],
    ['/guides/inspect-codex-jsonl', 'inspect_codex'],
    ['/guides/jsonl-file-reader-mac', 'jsonl_reader'],
    ['/guides/compare-jsonl-files', 'compare_jsonl'],
  ]) {
    const { win, requests } = browser(path + '/?utm_source=chatgpt.com&prompt=SECRET#SECRET');
    win.document.referrer = 'https://external.example/SECRET';
    installAnalytics(token, host, win);
    const click = Object.assign(new Event('click'), { button: 0 });
    Object.defineProperty(click, 'target', { value: { closest: () => ({ dataset: { store: 'guide' } }) } });
    win.document.dispatchEvent(click);
    win.dispatchEvent(new Event('pagehide'));
    assert.deepEqual(requests.map(r => r.event), ['$pageview', 'website.app_store_clicked', '$pageleave']);
    for (const { properties: p, opts } of requests) {
      assert.equal(p.page, name);
      assert.equal(p.$pathname, path);
      assert.equal(p.$current_url, 'https://jsonlviewer.app' + path);
      assert.equal(p.source, 'chatgpt');
      assert.doesNotMatch(opts.body, /SECRET|prompt|external\.example|utm_source=/);
    }
    assert.equal(requests[1].properties.placement, 'guide');
    assert.equal(requests[2].properties.$prev_pageview_pathname, path);
  }
});

test('only known paths and referring domains can appear in web properties', () => {
  const ids = new Set();
  for (const [path, expected, name] of [
    ...routes.map(route => [route.path, route.path, route.name]),
    ['/privacy/', '/privacy', 'privacy'], ['/private/SECRET', '/404', 'other'],
    ['/guides/inspect-codex-jsonl/SECRET', '/404', 'other'], ['/guides/%SECRET', '/404', 'other'],
  ]) {
    const { win, requests } = browser(path);
    win.document.referrer = 'https://www.producthunt.com/subpath/SECRET?campaign=SECRET';
    installAnalytics(token, host, win);
    const { properties: p, opts } = requests[0];
    assert.equal(p.page, name);
    assert.equal(p.$pathname, expected);
    assert.equal(p.$referring_domain, 'producthunt.com');
    assert.equal(p.source, 'product_hunt');
    assert.doesNotMatch(opts.body, /SECRET|private|campaign/);
    assert.ok(!ids.has(p.$pageview_id));
    ids.add(p.$pageview_id);
  }
});

test('no events for unactivated prerenders, opt-outs, invalid config, mirrors or previews', () => {
  for (const [path, config, preferences] of [
    ['https://mmiroslav.github.io/JSONL-Viewer/'], ['http://localhost:4321/'],
    ['https://preview.workers.dev/'], ['https://jsonlviewer.app.evil.example'],
    ['/', [undefined, host]], ['/', [token, 'https://us.i.posthog.com']], ['/', ['wrong', host]],
    ['/', undefined, { globalPrivacyControl: true }], ['/', undefined, { doNotTrack: '1' }],
  ]) {
    const { win, requests } = browser(path);
    Object.assign(win.navigator, preferences);
    installAnalytics(...(config || [token, host]), win);
    win.dispatchEvent(new Event('pagehide'));
    assert.deepEqual(requests, []);
  }
  const { win, requests } = browser();
  win.document.prerendering = true;
  installAnalytics(token, host, win);
  win.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(requests, []);
  win.document.prerendering = false;
  win.document.dispatchEvent(new Event('prerenderingchange'));
  win.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(requests.map(r => r.event), ['$pageview', '$pageleave']);
});

// Only known routes and explicit actions. Never forward a browser URL or DOM text.
const site = 'https://jsonlviewer.app';
const storePositions = ['header', 'hero', 'footer', 'changelog'];
const pages = ['features', 'guides', 'changelog', 'support', 'privacy'];
const directories = [
  { source: 'product_hunt', domain: 'producthunt.com', tags: ['producthunt'] },
  { source: 'nextgen_tools', domain: 'nxgntools.com', tags: ['nxgntools', 'nxgn_tools', 'nextgentools'] },
  { source: 'hacker_news', domain: 'news.ycombinator.com', tags: ['hackernews', 'hn', 'hacker-news'] },
  { source: 'fileinfo', domain: 'fileinfo.com', tags: ['file_info', 'file-info'] },
  { source: 'saasearch', domain: 'saasearch.io', tags: [] },
  { source: 'dockyard', domain: 'favtray.com', tags: ['favtray'] },
  { source: 'toolgrep', domain: 'toolgrep.com', tags: [] },
  { source: 'mac_app_directory', domain: 'macapp.directory', tags: ['macappdirectory', 'mac-app-directory'] },
  { source: 'ignlab', domain: 'launch.ignlab.net', tags: [] },
  { source: 'apprater', domain: 'apprater.net', tags: [] },
  { source: 'develif', domain: 'develif.com', tags: [] },
  { source: 'curlship', domain: 'curlship.com', tags: [] },
  { source: 'unloc', domain: 'unloc.tools', tags: [] },
  { source: 'launchfree', domain: 'launchfree.io', tags: [] },
  { source: 'techloghub', domain: 'techloghub.com', tags: [] },
  { source: 'spotmy', domain: 'spotmy.app', tags: [] },
];

export function trafficSource(referrer, search) {
  const params = new URLSearchParams(search);
  // Prefer a recognized listing tag, then a campaign tag, then the actual referrer.
  for (const key of ['ref', 'utm_source']) {
    const tag = params.get(key)?.toLowerCase();
    if (!tag) continue;
    const match = directories.find(d => d.source === tag || d.domain === tag || d.tags.includes(tag));
    if (match) return match.source;
  }
  if (!referrer) return 'direct_or_unknown';
  try {
    const { hostname } = new URL(referrer);
    if (hostname === 'jsonlviewer.app') return 'internal';
    const match = directories.find(d => hostname === d.domain || hostname.endsWith('.' + d.domain));
    return match?.source ?? 'other';
  } catch {
    return 'direct_or_unknown';
  }
}

export function observeActions(doc, send) {
  if (doc.prerendering) {
    doc.addEventListener('prerenderingchange', () => observeActions(doc, send), { once: true });
    return;
  }
  send('$pageview', {});

  const demo = doc.getElementById('demo');
  const used = new Set();
  function firstUse(action) {
    if (used.has(action)) return;
    used.add(action);
    send('website.demo_used', { action });
  }

  function linkClicked(event) {
    if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    const link = event.target.closest?.('a');
    if (!link) return;
    const placement = link.dataset.store;
    if (storePositions.includes(placement)) {
      send('website.app_store_clicked', { placement, demo_used: used.size > 0 });
    } else if (demo && link.getAttribute('href') === '#demo') {
      send('website.demo_clicked', {});
    }
  }
  doc.addEventListener('click', linkClicked);
  doc.addEventListener('auxclick', linkClicked);
  if (!demo) return;

  const search = demo.querySelector('input[type="search"]');
  search.addEventListener('input', () => {
    if (search.value.trim()) firstUse('search');
  });
  const level = demo.querySelector('select');
  level.addEventListener('change', () => {
    if (level.value) firstUse('filter');
  });
  demo.querySelector('.demo-hint button').addEventListener('click', () => firstUse('example'));
  demo.addEventListener('click', event => {
    const file = event.target.closest?.('[data-file]');
    if (file?.getAttribute('aria-pressed') === 'false') firstUse('switch_file');
  }, true);
  demo.addEventListener('toggle', event => {
    if (event.target.matches('details[open]')) firstUse('expand_row');
  }, true);
}

export function installAnalytics(token, host, win = window) {
  if (!token?.startsWith('phc_') || host !== 'https://eu.i.posthog.com') return;
  const { location, document, navigator, crypto } = win;
  if (location.origin !== site || navigator.globalPrivacyControl ||
      navigator.doNotTrack === '1' || !crypto?.randomUUID) return;

  const path = location.pathname.replace(/^\//, '').replace(/\/$/, '');
  const page = path === '' ? 'home' : pages.includes(path) ? path : 'other';
  const pathname = page === 'home' ? '/' : page === 'other' ? '/404' : '/' + page;
  const source = trafficSource(document.referrer, location.search);
  const referrer = trafficSource(document.referrer, '');
  const pageviewId = crypto.randomUUID();
  // Match posthog-js cookieless_mode: 'always'. PostHog assigns visitor and
  // session IDs at ingestion. The random pageview ID only joins this document's events.
  const common = {
    environment: 'website', page, source,
    $cookieless_mode: true, $process_person_profile: false, $geoip_disable: true,
    $raw_user_agent: navigator.userAgent,
    $pageview_id: pageviewId,
    $host: 'jsonlviewer.app', $pathname: pathname, $current_url: site + pathname,
  };
  const referringSite = directories.find(d => d.source === referrer);
  if (referringSite) common.$referring_domain = referringSite.domain;
  if (referrer === 'internal') common.$referring_domain = 'jsonlviewer.app';
  // Only a recognized tag can override the referrer. Never copy a raw query value.
  if (source !== referrer) common.$utm_source = source;

  async function capture(event, fields) {
    try {
      await win.fetch(host + '/i/v0/e/', {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        redirect: 'error', keepalive: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: token, distinct_id: '$posthog_cookieless', event,
          uuid: event === '$pageview' ? pageviewId : crypto.randomUUID(),
          properties: { ...common, ...fields },
        }),
      });
    } catch {
      // Navigation and the demo must work even when analytics is blocked.
    }
  }

  observeActions(document, (event, fields) => {
    if (event === '$pageview') {
      const start = win.performance.now();
      win.addEventListener('pagehide', () => capture('$pageleave', {
        $prev_pageview_id: pageviewId,
        $prev_pageview_pathname: pathname,
        $prev_pageview_duration: (win.performance.now() - start) / 1000,
      }), { once: true });
    }
    capture(event, fields);
  });
}

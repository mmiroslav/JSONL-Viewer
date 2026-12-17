// One page view per document and explicit actions. No persistent storage, URLs or element text.
const storePositions = ['header', 'hero', 'footer', 'changelog'];
const pages = ['features', 'guides', 'changelog', 'support', 'privacy'];

export function trafficSource(referrer, search) {
  const params = new URLSearchParams(search);
  if (['ref', 'utm_source'].some(key => /^(producthunt|product_hunt|producthunt\.com)$/i.test(params.get(key) || ''))) {
    return 'product_hunt';
  }
  if (!referrer) return 'direct_or_unknown';
  try {
    const { hostname } = new URL(referrer);
    if (hostname === 'jsonlviewer.app') return 'internal';
    return /(^|\.)producthunt\.com$/.test(hostname) ? 'product_hunt' : 'other';
  } catch {
    return 'direct_or_unknown';
  }
}

export function observeActions(doc, send) {
  const pageViewed = () => send('website.page_viewed', {});
  if (doc.prerendering) doc.addEventListener('prerenderingchange', pageViewed, { once: true });
  else pageViewed();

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

export function installAnalytics(token, host) {
  if (location.origin !== 'https://jsonlviewer.app' || !token?.startsWith('phc_') ||
      host !== 'https://eu.i.posthog.com' || navigator.globalPrivacyControl ||
      navigator.doNotTrack === '1' || !globalThis.crypto?.randomUUID) return;

  const path = location.pathname.replace(/^\//, '').replace(/\/$/, '');
  const page = path === '' ? 'home' : pages.includes(path) ? path : 'other';
  const source = trafficSource(document.referrer, location.search);
  // One random ID groups interactions only within this document, never across pages or app installs.
  const distinct_id = crypto.randomUUID();
  observeActions(document, async (event, fields) => {
    try {
      await fetch(host + '/i/v0/e/', {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        redirect: 'error', keepalive: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: token, distinct_id, event,
          properties: {
            environment: 'website', page, source, ...fields,
            $process_person_profile: false, $geoip_disable: true,
          },
        }),
      });
    } catch {
      // Navigation and the demo must work even when analytics is blocked.
    }
  });
}

// One entry per indexable HTML page. Names are stable analytics labels.
export const guides = [
  {
    path: '/guides/jsonl-file-reader-mac', name: 'jsonl_reader',
    title: 'JSONL File Reader for Mac',
    description: 'Open a .jsonl file from Finder and read one record per row. Try a four-line chat export to see how to match a reply to the right conversation.',
    sample: 'messages.jsonl', feature: 'fields',
  },
  {
    path: '/guides/follow-ndjson-log-mac', name: 'follow_ndjson',
    title: 'Follow a growing NDJSON log on Mac without Terminal',
    description: 'Track one checkout request as the log grows. Start with a 503 on line 2, append a retry and watch the same request return 200 on line 3.',
    sample: 'checkout.ndjson', feature: 'follow',
  },
  {
    path: '/guides/inspect-codex-jsonl', name: 'inspect_codex',
    title: 'Find a failed command in a Codex JSONL trace',
    description: 'Open a saved Codex JSONL trace on your Mac without writing a parser. In this example, npm test starts on line 1 and exits with code 1 on line 2.',
    sample: 'codex.jsonl', feature: 'inspect',
  },
];

export const routes = [
  { path: '/', name: 'home' },
  { path: '/features', name: 'features', nav: 'Features' },
  { path: '/guides', name: 'guides', nav: 'Guides' },
  ...guides,
  { path: '/changelog', name: 'changelog', nav: 'What’s new' },
  { path: '/support', name: 'support', nav: 'Support' },
  { path: '/privacy', name: 'privacy' },
];

// Unlisted until the app ships. Keep out of routes and guides.
export const comparisonPreview = {
  path: '/guides/compare-jsonl-files', name: 'compare_jsonl',
  title: 'Compare two JSONL files on Mac by ID or line number',
  description: 'Both test runs passed four of five cases, but a different case failed. Match reordered JSONL records by ID to find the regression, the recovery and a duplicate.',
  feature: 'fields',
};

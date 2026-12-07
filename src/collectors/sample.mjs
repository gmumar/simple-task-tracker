// Sample collector. Copy this file to start a new one.
//
// A collector is a plain ES module in src/collectors/ (or the git-ignored
// src/collectors/private/ for employer-specific ones) that exports:
//
//   id            unique string
//   label         shown in the Inbox
//   configFields  optional [{ key, label, placeholder, multiline }] edited in the Inbox
//   collect({ since, config }) -> [{ source, external_id, title, url, occurred_at, raw }]
//
// `since` is a Date. `occurred_at` may be a Date, ISO string or epoch ms.
// `external_id` must be stable: items already in the inbox are skipped.
// Collectors run locally. Never send work content to an external service.

export const id = 'sample';
export const label = 'Sample data';
export const configFields = [];

export async function collect({ since }) {
  const now = Date.now();
  return [
    {
      source: 'sample',
      external_id: 'sample:design-review-1',
      title: 'Reviewed the caching design doc for the search team',
      url: 'https://example.com/docs/caching-design',
      occurred_at: now - 2 * 86400000,
      raw: { note: 'Sample item. Dismiss it.', since: since.toISOString() },
    },
    {
      source: 'sample',
      external_id: 'sample:launch-1',
      title: 'Launched batch export to all regions',
      url: 'https://example.com/launches/batch-export',
      occurred_at: now - 86400000,
      raw: { note: 'Sample item. Dismiss it.' },
    },
  ];
}

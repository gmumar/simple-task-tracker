// Git log collector: your own commits from local repositories.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const id = 'git-log';
export const label = 'Git log';
export const configFields = [
  { key: 'repos', label: 'Repository paths (one per line)', placeholder: '/Users/me/code/service', multiline: true },
  { key: 'author', label: 'Author filter (email or name, optional)', placeholder: 'me@example.com' },
];

function webUrl(remote, hash) {
  const m = /^(?:git@|https?:\/\/)([^/:]+)[/:](.+?)(?:\.git)?$/.exec(remote.trim());
  if (!m) return null;
  return `https://${m[1]}/${m[2]}/commit/${hash}`;
}

export async function collect({ since, config = {} }) {
  const repos = String(config.repos || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const items = [];
  for (const repo of repos) {
    const args = ['-C', repo, 'log', `--since=${since.toISOString()}`, '--no-merges', '--pretty=format:%H%x1f%s%x1f%aI%x1f%an%x1e'];
    if (config.author) args.push(`--author=${config.author}`);
    const { stdout } = await run('git', args, { maxBuffer: 20 * 1024 * 1024 });
    let remote = '';
    try {
      remote = (await run('git', ['-C', repo, 'config', '--get', 'remote.origin.url'])).stdout;
    } catch {}
    const name = repo.split('/').filter(Boolean).pop();
    for (const rec of stdout.split('\x1e')) {
      const [hash, subject, date, author] = rec.trim().split('\x1f');
      if (!hash) continue;
      items.push({
        source: 'git-log',
        external_id: `git:${hash}`,
        title: `${name}: ${subject}`,
        url: remote ? webUrl(remote, hash) : null,
        occurred_at: date,
        raw: { repo, hash, author },
      });
    }
  }
  return items;
}

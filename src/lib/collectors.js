// Loads collector plugins from src/collectors/*.mjs and src/collectors/private/*.mjs
// at runtime (not bundled), so private collectors never need to be in the repo.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

function collectorFiles() {
  // Built with join() on an array so the bundler does not try to trace these runtime paths.
  const base = [process.cwd(), 'src', 'collectors'].join(path.sep);
  const out = [];
  for (const dir of [base, [base, 'private'].join(path.sep)]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.mjs')) out.push([dir, f].join(path.sep));
  }
  return out;
}

export async function loadCollectors() {
  const list = [];
  for (const file of collectorFiles()) {
    try {
      const href = `${pathToFileURL(file).href}?v=${fs.statSync(file).mtimeMs}`;
      const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ href);
      if (typeof mod.collect !== 'function' || !mod.id) continue;
      list.push({
        id: String(mod.id),
        label: String(mod.label || mod.id),
        configFields: Array.isArray(mod.configFields) ? mod.configFields : [],
        private: file.includes(`${path.sep}private${path.sep}`),
        collect: mod.collect,
      });
    } catch (e) {
      list.push({ id: path.basename(file, '.mjs'), label: path.basename(file), configFields: [], error: String(e.message || e) });
    }
  }
  return list;
}

// Lets plain Node import the app's server modules: resolves "@/..." and extensionless paths.
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@/')) {
      let p = path.join(root, 'src', spec.slice(2));
      if (!path.extname(p)) p += '.js';
      return next(pathToFileURL(p).href, ctx);
    }
    if (spec.startsWith('.') && ctx.parentURL?.includes('/src/') && !path.extname(spec)) {
      return next(`${spec}.js`, ctx);
    }
    return next(spec, ctx);
  },
});

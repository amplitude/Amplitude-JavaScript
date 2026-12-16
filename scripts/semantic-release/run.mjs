import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import semanticRelease, { getLogger, resolveConfig, resolveEnvCi } from '@semantic-release/core';
import releaseConfig from '../../release.config.js';

const require = createRequire(import.meta.url);
const cwd = process.cwd();
const env = { ...process.env };
const envCi = resolveEnvCi({ cwd, env });
const context = { cwd, env, envCi, stdout: process.stdout, stderr: process.stderr };
context.logger = getLogger(context);

if (envCi.isCi && envCi.isPr) {
  context.logger.log('Skipping release from a pull request.');
} else {
  const dryRun = !envCi.isCi || process.argv.includes('--dry-run');
  const plugins = releaseConfig.plugins.map((entry) => {
    const [name, options] = Array.isArray(entry) ? entry : [entry];
    const path = name.startsWith('.') ? resolve(cwd, name) : require.resolve(name);
    return options ? [path, options] : path;
  });
  const release = await resolveConfig(context, { dryRun, plugins }, { buildPlugins: true });
  await semanticRelease({ context: { ...context, options: release.options }, plugins: release.plugins });
}

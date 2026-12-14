import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getIDToken } from '@actions/core';
import semver from 'semver';
import { runPnpm } from './pnpm.mjs';

const npmRegistry = 'https://registry.npmjs.org/';

const readManifest = async ({ cwd }) => JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8'));

const getRegistry = (manifest, { env }) => manifest.publishConfig?.registry || env.NPM_CONFIG_REGISTRY || npmRegistry;

const getTag = (channel) => {
  if (!channel) return 'latest';
  return semver.validRange(channel) ? `release-${channel}` : channel;
};

const isNpmRegistry = (registry) => new URL(registry).href === npmRegistry;

const withRegistryToken = (context, registry) => {
  if (!context.env.NPM_TOKEN) return context;
  const { host, pathname } = new URL(registry);
  const key = `npm_config_//${host}${pathname.replace(/\/?$/, '/')}:_authToken`;
  return { ...context, env: { [key]: context.env.NPM_TOKEN, ...context.env } };
};

const getRelease = (manifest, version, tag, registry) => ({
  name: `npm package (@${tag} dist-tag)`,
  url: isNpmRegistry(registry) ? `https://www.npmjs.com/package/${manifest.name}/v/${version}` : undefined,
  channel: tag,
});

async function verifyTrustedPublishing(name) {
  const idToken = await getIDToken('npm:registry.npmjs.org');
  const response = await fetch(`${npmRegistry}-/npm/v1/oidc/token/exchange/package/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok || !(await response.json()).token) {
    throw new Error(`npm rejected trusted publishing for ${name} (HTTP ${response.status})`);
  }
}

export async function verifyConditions(_config, context) {
  const manifest = await readManifest(context);
  const registry = getRegistry(manifest, context);
  await runPnpm(['--version'], context);
  if (isNpmRegistry(registry) && context.env.GITHUB_ACTIONS === 'true') {
    try {
      await verifyTrustedPublishing(manifest.name);
      context.logger.log('Verified npm trusted publishing for %s', manifest.name);
      return;
    } catch (error) {
      if (!context.env.NPM_TOKEN) throw error;
    }
  }

  await runPnpm(['whoami', '--registry', registry], withRegistryToken(context, registry));
}

export async function prepare(_config, context) {
  await runPnpm(['version', context.nextRelease.version, '--no-git-tag-version', '--allow-same-version'], context);
}

export async function publish(_config, context) {
  const manifest = await readManifest(context);
  const { version, channel } = context.nextRelease;
  const tag = getTag(channel);
  const registry = getRegistry(manifest, context);
  await runPnpm(
    ['publish', '--no-git-checks', '--tag', tag, '--registry', registry],
    withRegistryToken(context, registry),
  );
  return getRelease(manifest, version, tag, registry);
}

export async function addChannel(_config, context) {
  const manifest = await readManifest(context);
  const { version, channel } = context.nextRelease;
  const tag = getTag(channel);
  const registry = getRegistry(manifest, context);
  await runPnpm(
    ['dist-tag', 'add', `${manifest.name}@${version}`, tag, '--registry', registry],
    withRegistryToken(context, registry),
  );
  return getRelease(manifest, version, tag, registry);
}

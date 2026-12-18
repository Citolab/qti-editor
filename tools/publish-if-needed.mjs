#!/usr/bin/env node
/**
 * Why this script exists:
 * - Added during the manual-release pipeline refactor (umbrella-driven publish + Storybook deploy).
 * - You asked for publishing to be idempotent: do not fail if a package version is already on npm.
 * - You also asked to only publish when a version is not yet published, and to fail on real infra/auth errors.
 *
 * Why it lives in-repo:
 * - It gives every package in `packages/*` one shared, auditable publish behavior.
 * - CI and local/manual release use the same logic, avoiding workflow-specific shell duplication.
 */
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgPath = resolve(process.cwd(), 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const { name, version } = pkg;

if (!name || !version) {
  console.error('Missing package name or version in package.json');
  process.exit(1);
}

const packageRef = `${name}@${version}`;
const registry = 'https://registry.npmjs.org/';

/*
 * The dist-tag. On `next` changesets is in pre mode and `.changeset/pre.json` names the tag
 * (`next`); without `--tag` npm would put the prerelease on `latest`, and every host installing
 * the package without a range would get it. Read here rather than passed in, so no way of calling
 * this script can forget it. A prerelease version outside pre mode has no tag to go to: refused.
 */
const preJsonPath = resolve(dirname(fileURLToPath(import.meta.url)), '../.changeset/pre.json');
const distTag = existsSync(preJsonPath) ? JSON.parse(readFileSync(preJsonPath, 'utf8')).tag : null;

if (!distTag && version.includes('-')) {
  console.error(
    `Refusing to publish ${packageRef}: it is a prerelease, and changesets is not in pre mode, so it would go to the latest tag.`
  );
  process.exit(1);
}

function isTruthy(value) {
  return /^(1|true|yes|on)$/i.test(`${value ?? ''}`.trim());
}

function shouldUseProvenance() {
  const provenanceRequested = isTruthy(process.env.NPM_CONFIG_PROVENANCE ?? process.env.npm_config_provenance);

  if (!provenanceRequested) {
    return false;
  }

  const isGitHubActions = process.env.GITHUB_ACTIONS === 'true';
  const hasOidcTokenRequest =
    Boolean(process.env.ACTIONS_ID_TOKEN_REQUEST_URL) && Boolean(process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN);

  if (!isGitHubActions) {
    console.warn('Skipping npm provenance: supported trusted publishing provider not detected.');
    return false;
  }

  if (!hasOidcTokenRequest) {
    console.error(
      'npm provenance was requested in GitHub Actions, but OIDC token request environment variables are missing.'
    );
    process.exit(1);
  }

  return true;
}

const view = spawnSync('npm', ['view', packageRef, 'version', '--registry', registry], {
  stdio: 'pipe',
  encoding: 'utf8'
});

if (view.error) {
  console.error(`Failed to check publish state for ${packageRef}:`, view.error.message);
  process.exit(1);
}

if (view.status === 0) {
  console.log(`Skipping publish: ${packageRef} is already published.`);
  process.exit(0);
}

const viewOutput = `${view.stdout ?? ''}\n${view.stderr ?? ''}`.trim();
const isNotFound = /E404|404 Not Found|is not in this registry|No match found for version/i.test(viewOutput);

if (!isNotFound) {
  console.error(`Failed to verify whether ${packageRef} is published.`);
  if (viewOutput) {
    console.error(viewOutput);
  }
  process.exit(view.status ?? 1);
}

console.log(`Version not found in npm registry, publishing ${packageRef}${distTag ? ` under the ${distTag} tag` : ''}.`);

const publishArgs = ['publish', '--access', 'public', '--ignore-scripts', '--no-git-checks'];
if (distTag) {
  publishArgs.push('--tag', distTag);
}

if (shouldUseProvenance()) {
  publishArgs.splice(1, 0, '--provenance');
}

const publish = spawnSync('pnpm', publishArgs, {
  stdio: 'pipe',
  encoding: 'utf8'
});

if (publish.error) {
  console.error(`Failed to publish ${packageRef}:`, publish.error.message);
  process.exit(1);
}

if (publish.stdout) {
  process.stdout.write(publish.stdout);
}

if (publish.stderr) {
  process.stderr.write(publish.stderr);
}

if (publish.status !== 0) {
  const publishOutput = `${publish.stdout ?? ''}\n${publish.stderr ?? ''}`.trim();
  const isRegistryPermission404 =
    /PUT https:\/\/registry\.npmjs\.org\/.+\s404/i.test(publishOutput) &&
    /could not be found or you do not have permission to access it/i.test(publishOutput);

  if (isRegistryPermission404) {
    console.error(
      `Publish failed for ${packageRef}: npm accepted the registry URL but rejected the publish request for this scope/package.`
    );
    console.error(
      'This usually means the current npm account or token does not have publish rights for the @citolab scope.'
    );
    console.error('Verify with `npm whoami` and confirm that account can publish @citolab packages.');
  }
}

process.exit(publish.status ?? 1);

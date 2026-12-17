// The git and workspace lookups the reconcile scripts share. Plain Node, no dependencies, run from any folder of the
// repository.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Runs git and returns its standard output, or `fallback` when git exits non-zero and a fallback is given.
 */
export const git = (args, fallback) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    if (fallback !== undefined) {
      return fallback;
    }
    throw new Error(`git ${args.join(' ')} failed: ${error.stderr || error.message}`);
  }
};

/**
 * Runs git and returns its exit code and standard output, whatever the exit code.
 */
export const gitStatus = (args) => {
  try {
    return { code: 0, stdout: execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch (error) {
    return { code: error.status ?? 1, stdout: error.stdout ?? '' };
  }
};

/**
 * The non-empty lines of a text.
 */
export const lines = (text) => text.split('\n').filter((line) => line.length > 0);

/**
 * The repository root.
 */
export const root = () => git(['rev-parse', '--show-toplevel']).trim();

// The workspace folder a path lies in (`apps/<name>`, `packages/<name>`, `projects/<project>/apps/<name>` or
// `projects/<project>/packages/<name>`); for any other path its project folder or its first folder.
export const areaOf = (path) => {
  const parts = path.split('/');
  if (parts[0] === 'projects' && parts.length > 3 && (parts[2] === 'apps' || parts[2] === 'packages')) {
    return parts.slice(0, 4).join('/');
  }
  if (parts[0] === 'projects' && parts.length > 2) {
    return parts.slice(0, 2).join('/');
  }
  if ((parts[0] === 'apps' || parts[0] === 'packages') && parts.length > 2) {
    return parts.slice(0, 2).join('/');
  }
  return parts.length > 1 ? parts[0] : '(root)';
};

/**
 * The workspace folders a ref holds, each with its package name: every folder of the workspace globs with a
 * `package.json`.
 */
export const workspacesAt = (ref) => {
  const manifests = lines(git(['ls-tree', '-r', '--name-only', ref, '--', 'apps', 'packages', 'projects'], '')).filter((path) => {
    return /^(apps|packages)\/[^/]+\/package\.json$/.test(path) || /^projects\/[^/]+\/(apps|packages)\/[^/]+\/package\.json$/.test(path);
  });
  return manifests.map((manifest) => {
    const folder = manifest.slice(0, -'/package.json'.length);
    const name = JSON.parse(git(['show', `${ref}:${manifest}`])).name;
    return { folder, name };
  });
};

/**
 * The workspace folders of the working tree, each with its package name. The pathspecs carry `:(glob)` magic,
 * since a plain pathspec's `*` crosses `/` and would count a test fixture's `package.json` as a workspace.
 */
export const workspacesInTree = (top) => {
  const globs = ['apps/*/package.json', 'packages/*/package.json', 'projects/*/apps/*/package.json', 'projects/*/packages/*/package.json'];
  const manifests = lines(git(['ls-files', '--', ...globs.map((glob) => `:(glob)${glob}`)], ''));
  return manifests
    .filter((manifest) => existsSync(join(top, manifest)))
    .map((manifest) => {
      return { folder: manifest.slice(0, -'/package.json'.length), name: JSON.parse(readFileSync(join(top, manifest), 'utf8')).name };
    });
};

/**
 * Counts the items of a list by a key, largest count first.
 */
export const countBy = (items, key) => {
  const counts = new Map();
  for (const item of items) {
    const k = key(item);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

/**
 * A text cut to a width, with an ellipsis where it was cut.
 */
export const clip = (text, width = 200) => (text.length > width ? `${text.slice(0, width - 1)}…` : text);

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { lines, OUTPUT_LIMIT } from './script-lib.mjs';

/**
 * The patterns of the workspace manifests (the root `package.json`'s workspace globs), as git pathspecs with
 * `:(glob)` magic: a plain pathspec's `*` crosses `/` and would count a test fixture's `package.json` as a workspace.
 */
const WORKSPACE_MANIFESTS = [':(glob)apps/*/package.json', ':(glob)packages/*/package.json', ':(glob)projects/*/apps/*/package.json', ':(glob)projects/*/packages/*/package.json'];

/**
 * The same patterns as a regular expression over the paths `git ls-tree` lists, which takes no pathspec magic.
 */
const WORKSPACE_MANIFEST = /^(?:projects\/[^/]+\/)?(?:apps|packages)\/[^/]+\/package\.json$/u;

/**
 * The folders that hold a workspace: `apps/<name>`, `packages/<name>` and `apps/` or `packages/` of a project.
 */
const WORKSPACE_GROUPS = ['apps', 'packages'];

/**
 * The options every git command runs with: its output as text, its standard error kept for the failure message.
 */
const GIT_OPTIONS = {
  encoding: 'utf8',
  maxBuffer: OUTPUT_LIMIT,
  stdio: ['ignore', 'pipe', 'pipe'],
};

/**
 * Runs git and returns its standard output, or `fallback` when git exits non-zero and a fallback is given.
 */
export const git = (args, fallback) => {
  try {
    return execFileSync('git', args, GIT_OPTIONS);
  } catch (error) {
    if (fallback !== undefined) {
      return fallback;
    }

    throw new Error(`git ${args.join(' ')} failed: ${error.stderr ?? error.message}`, {
      cause: error,
    });
  }
};

/**
 * Runs git and returns its exit code and standard output, whatever the exit code.
 */
export const gitStatus = (args) => {
  try {
    return {
      code: 0,
      stdout: execFileSync('git', args, GIT_OPTIONS),
    };
  } catch (error) {
    return {
      code: error.status ?? 1,
      stdout: error.stdout ?? '',
    };
  }
};

/**
 * The repository root.
 */
export const root = () => {
  return git(['rev-parse', '--show-toplevel']).trim();
};

/**
 * The repository root, made the working directory, since the scripts name every path from it.
 */
export const enterRoot = () => {
  const top = root();

  globalThis.process.chdir(top);

  return top;
};

/**
 * The workspace folder of a path inside a project (`projects/<project>/apps/<name>`), or the project's folder.
 */
const projectAreaOf = (parts) => {
  const group = parts.at(2);

  if (parts.length > 3 && WORKSPACE_GROUPS.includes(group)) {
    return parts.slice(0, 4).join('/');
  }

  return parts.slice(0, 2).join('/');
};

/**
 * The workspace folder a path lies in (`apps/<name>`, `packages/<name>`, `projects/<project>/apps/<name>` or
 * `projects/<project>/packages/<name>`); for any other path its project folder or its first folder.
 */
export const areaOf = (path) => {
  const parts = path.split('/');
  const [first] = parts;

  if (first === 'projects' && parts.length > 2) {
    return projectAreaOf(parts);
  }

  if (WORKSPACE_GROUPS.includes(first) && parts.length > 2) {
    return parts.slice(0, 2).join('/');
  }

  if (parts.length > 1) {
    return first;
  }

  return '(root)';
};

/**
 * The package name a manifest's text gives, or `null` where the text is not JSON (a manifest with conflict markers).
 */
const nameOf = (manifest) => {
  try {
    return JSON.parse(manifest).name ?? null;
  } catch {
    return null;
  }
};

/**
 * The workspace folder of a manifest's path.
 */
const folderOf = (manifest) => {
  return manifest.slice(0, -'/package.json'.length);
};

/**
 * The workspace folders a ref holds, each with its package name (`null` where its manifest does not parse).
 */
export const workspacesAt = (ref) => {
  const paths = lines(git(['ls-tree', '-r', '--name-only', ref, '--', ...WORKSPACE_GROUPS, 'projects'], ''));

  const manifests = paths.filter((path) => {
    return WORKSPACE_MANIFEST.test(path);
  });

  return manifests.map((manifest) => {
    return {
      folder: folderOf(manifest),
      name: nameOf(git(['show', `${ref}:${manifest}`])),
    };
  });
};

/**
 * The workspace folders of the working tree, each with its package name (`null` where its manifest does not parse).
 */
export const workspacesInTree = (top) => {
  const manifests = lines(git(['ls-files', '--', ...WORKSPACE_MANIFESTS], ''));

  return manifests
    .filter((manifest) => {
      return existsSync(join(top, manifest));
    })
    .map((manifest) => {
      return {
        folder: folderOf(manifest),
        name: nameOf(readFileSync(join(top, manifest), 'utf8')),
      };
    });
};

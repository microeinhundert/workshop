import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * How much output one git command or test run may write before Node stops reading it: 1 GiB, enough for a `git grep`
 * across the whole repository.
 */
export const OUTPUT_LIMIT = 1_073_741_824;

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
 * The non-empty lines of a text.
 */
export const lines = (text) => {
  return text.split('\n').filter((line) => {
    return line.length > 0;
  });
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
 * Writes lines to standard output.
 */
export const print = (...texts) => {
  globalThis.process.stdout.write(`${texts.join('\n')}\n`);
};

/**
 * Ends the script with an exit code, after writing a message to standard error where it is given one.
 */
export const exitWith = (code, message = '') => {
  if (message !== '') {
    globalThis.process.stderr.write(`${message}\n`);
  }

  // The one write the scripts make to a shared object: Node reads the exit code from it when the script ends.
  globalThis.process.exitCode = code;
};

/**
 * The command's arguments when there are at least `count` of them (flags such as `--width` not counted); otherwise
 * writes the usage, sets the exit code to 2 and returns `null`, so the script stops.
 */
export const argumentsOr = (count, usage) => {
  const args = globalThis.process.argv.slice(2);

  const given = args.filter((arg) => {
    return !arg.startsWith('--');
  });

  if (given.length >= count) {
    return args;
  }

  exitWith(2, `usage: ${usage}`);

  return null;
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

/**
 * Counts the items of a list by a key, as `[key, count]` pairs, largest count first and then by key.
 */
export const countBy = (items, keyOf) => {
  const counts = [...Map.groupBy(items, keyOf)].map(([key, group]) => {
    return [key, group.length];
  });

  return counts.toSorted(([leftKey, leftCount], [rightKey, rightCount]) => {
    return rightCount - leftCount || leftKey.localeCompare(rightKey);
  });
};

/**
 * A text cut to a width, with an ellipsis where it was cut.
 */
export const clip = (text, width = 200) => {
  if (text.length <= width) {
    return text;
  }

  return `${text.slice(0, width - 1)}…`;
};

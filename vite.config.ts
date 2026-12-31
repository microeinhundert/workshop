import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite-plus';

import { everyTasks } from './scripts/every-script.ts';

/**
 * The lint configuration of the root, which has no rules: a lint run from here would lint a package's files without the
 * package's rules and pass them, so it stops and names the command that lints them from the package. Only a process that
 * may run Oxlint loads the check, which brings Effect, so `vp fmt` reads this file as fast as before.
 *
 * It is a field that has to be computed for the check to run at all: Vite+ reads the fields it can from the text of this
 * file, and where the text has no `lint` it lets Oxlint run without a configuration and never evaluates the file.
 */
const rootLint = async () => {
  if (process.argv[1]?.includes('oxlint')) {
    const { refuseRootLint } = await import('@microeinhundert/oxlint-config/check-wrapper');

    refuseRootLint();
  }

  return {};
};

/**
 * The repository root, the folder of this configuration.
 */
const ROOT = dirname(fileURLToPath(import.meta.url));

// A format run from the root that names no path would rewrite every file of the workspace, the files other agents are
// editing included, so it stops and names the command that formats given files. A package's own `fmt` script runs in
// the package folder and passes. The check loads only for such a run.
if (process.argv[1]?.includes('oxfmt') && process.cwd() === ROOT && process.argv.slice(2).every((argument) => argument.startsWith('-'))) {
  const { refuseRootFormat } = await import('@microeinhundert/oxlint-config/check-wrapper');

  refuseRootFormat(ROOT);
}

/**
 * The skills installed from skills.sh, as `skills-lock.json` pins them.
 */
const LOCKED_SKILLS: { readonly [key: string]: unknown } = JSON.parse(readFileSync(new URL('./skills-lock.json', import.meta.url), 'utf8')).skills;

/**
 * Skills installed from skills.sh; `skills-lock.json` pins their content, so they stay byte for byte as
 * installed (`.agents/VENDORED.md`). They come from the lock file, so installing one needs no edit here.
 */
const VENDORED_AGENT_FILES = Object.keys(LOCKED_SKILLS).map((skill) => `.agents/skills/${skill}/**`);

/**
 * Build output, generated typings, local state, license notices kept as their authors wrote them, and the files a tool
 * writes in its own layout: the lockfile, and the baseline the checks' `baseline sync` writes one list item per
 * line, where the formatter would collapse a short list and fail the check of a file the tool just wrote.
 */
const GENERATED_FILES = ['**/*.module.css.d.ts', '**/dist/**', '.claude/**', '.codegraph/**', '**/LICENSE', '**/generated-specs/**', 'package-lock.json', 'workspace-checks.baseline.json'];

/**
 * The one format configuration of the workspace. `vp fmt` discovers it from any directory, so a package's `fmt` and
 * `fmt:check` tasks and a run from the repository root format a file the same way.
 */
export default defineConfig({
  fmt: {
    ignorePatterns: [...GENERATED_FILES, ...VENDORED_AGENT_FILES],
    // A `.jsonc` file is an example of a protocol message, which the kit reads as JSON: comments are taken out, but a
    // trailing comma would not parse.
    overrides: [
      {
        files: ['*.jsonc'],
        options: {
          trailingComma: 'none',
        },
      },
    ],
    printWidth: 260,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: {
      sortScripts: true,
    },
  },
  lint: await rootLint(),
  // How `vp run` runs the scripts of every workspace: it records what each reads, answers an unchanged one from its
  // cache, and needs no list of inputs. A script stays in its `package.json`; what it reads of the environment, its
  // program asks of the runner (`taskVariables` of the effect-kit, `HOUSE_WORKERS` of the lint configuration).
  run: {
    cache: {
      scripts: true,
    },
    tasks: everyTasks(ROOT),
  },
});

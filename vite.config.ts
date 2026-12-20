import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite-plus';

// The root holds no lint configuration: a lint run from here would lint a package's files without the package's rules
// and pass them, so it stops and names the command that lints them from the package. Only a process that may run
// Oxlint loads the check, which brings Effect, so `vp fmt` reads this file as fast as before.
if (process.argv[1]?.includes('oxlint')) {
  const { refuseRootLint } = await import('@microeinhundert/oxlint-config/check-wrapper');

  refuseRootLint();
}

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
 * Skills and rules installed from skills.sh; `skills-lock.json` pins their content, so they stay byte for byte as
 * installed (`.agents/VENDORED.md`). The skills come from the lock file, so installing one needs no edit here; a rule
 * is copied by hand and listed by hand.
 */
const VENDORED_AGENT_FILES = ['.agents/rules/cloudflare-workers.md', ...Object.keys(LOCKED_SKILLS).map((skill) => `.agents/skills/${skill}/**`)];

/**
 * The originals a project's workspace ports, kept in its `reference/` folder byte for byte as their authors published
 * them, third-party code and license notices included: no tool lays them out.
 */
const VENDORED_REFERENCES = ['projects/*/*/*/reference/**'];

/**
 * Build output, generated typings, local state, license notices kept as their authors wrote them, and the files a tool
 * writes in its own layout: the lockfile, and the baseline the checks' `baseline sync` writes one list item per
 * line, where the formatter would collapse a short list and fail the check of a file the tool just wrote.
 */
const GENERATED_FILES = ['**/.wrangler/**', '**/*.module.css.d.ts', '**/dist/**', '.claude/**', '.codegraph/**', '**/LICENSE', '**/generated-specs/**', 'package-lock.json', 'workspace-checks.baseline.json'];

/**
 * The one format configuration of the workspace. `vp fmt` discovers it from any directory, so a package's `fmt` and
 * `fmt:check` tasks and a run from the repository root format a file the same way.
 */
export default defineConfig({
  fmt: {
    ignorePatterns: [...GENERATED_FILES, ...VENDORED_AGENT_FILES, ...VENDORED_REFERENCES],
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
});

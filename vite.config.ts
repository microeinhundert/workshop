import { readFileSync } from 'node:fs';

import { defineConfig } from 'vite-plus';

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
 * Build output, generated typings, local state and license notices kept as their authors wrote them.
 */
const GENERATED_FILES = ['**/.wrangler/**', '**/*.module.css.d.ts', '**/dist/**', '.claude/**', '.codegraph/**', '**/LICENSE', 'apps/browser-tests/generated-specs/**', 'package-lock.json'];

/**
 * The one format configuration of the workspace. `vp fmt` discovers it from any directory, so a package's `fmt` and
 * `fmt:check` tasks and a run from the repository root format a file the same way.
 */
export default defineConfig({
  fmt: {
    ignorePatterns: [...GENERATED_FILES, ...VENDORED_AGENT_FILES],
    printWidth: 260,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: {
      sortScripts: true,
    },
  },
});

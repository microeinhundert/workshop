import { defineConfig } from 'vite-plus';

/**
 * Skills and rules installed from skills.sh; `skills-lock.json` pins their content, so they stay byte for byte as
 * installed (`.agents/VENDORED.md`).
 */
const VENDORED_AGENT_FILES = [
  '.agents/rules/cloudflare-workers.md',
  '.agents/skills/cloudflare/**',
  '.agents/skills/codebase-design/**',
  '.agents/skills/effect-ts/**',
  '.agents/skills/grilling/**',
  '.agents/skills/implement/**',
  '.agents/skills/remix/**',
  '.agents/skills/tdd/**',
  '.agents/skills/workers-best-practices/**',
  '.agents/skills/workers-development/**',
  '.agents/skills/wrangler/**',
];

/**
 * Build output, generated typings, local state and license notices kept as their authors wrote them.
 */
const GENERATED_FILES = [
  '**/.wrangler/**',
  '**/*.module.css.d.ts',
  '**/dist/**',
  '.claude/**',
  '.codegraph/**',
  'apps/browser-tests/generated-specs/**',
  'package-lock.json',
  'packages/oxlint-config/src/rules/LICENSE',
  'packages/oxlint-config/src/spacing/LICENSE',
];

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

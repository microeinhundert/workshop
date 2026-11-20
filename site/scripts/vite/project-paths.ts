/**
 * Build outputs, local runtime state and the CSS module typings that are generated, never edited or checked by hand.
 */
export const GENERATED_PATHS = ['dist/**', '.wrangler/**', 'src/**/*.module.css.d.ts'];

/**
 * Third-party files kept in their upstream form: the Sites Vite plugin and the vendored agent rule (copied verbatim), the agent skills installed by the skills CLI with its `skills-lock.json`, and the `.claude` symlink mirror of `.agents`.
 */
export const VENDORED_PATHS = [
  '.agents/VENDORED.md',
  '.agents/rules/**',
  '.agents/skills/cloudflare/**',
  '.agents/skills/codebase-design/**',
  '.agents/skills/effect-ts/**',
  '.agents/skills/grilling/**',
  '.agents/skills/implement/**',
  '.agents/skills/install-anti-slop/**',
  '.agents/skills/remix/**',
  '.agents/skills/tdd/**',
  '.agents/skills/workers-best-practices/**',
  '.agents/skills/workers-development/**',
  '.agents/skills/wrangler/**',
  '.claude/**',
  'skills-lock.json',
  'tooling/vite/sites/**',
];

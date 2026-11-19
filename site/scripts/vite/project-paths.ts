/**
 * Build outputs, local runtime state and the CSS module typings that are generated, never edited or checked by hand.
 */
export const GENERATED_PATHS = ['dist/**', '.wrangler/**', 'src/**/*.module.css.d.ts'];

/**
 * Third-party files copied verbatim into the repository (the Sites Vite plugin, agent skills and rules) and the `.claude` symlink mirror of `.agents`; they keep their upstream form.
 */
export const VENDORED_PATHS = [
  '.agents/VENDORED.md',
  '.agents/rules/**',
  '.agents/skills/cloudflare/**',
  '.agents/skills/effect-ts/**',
  '.agents/skills/install-anti-slop/**',
  '.agents/skills/remix/**',
  '.agents/skills/workers-best-practices/**',
  '.agents/skills/workers-development/**',
  '.agents/skills/wrangler/**',
  '.claude/**',
  'tooling/vite/sites/**',
];

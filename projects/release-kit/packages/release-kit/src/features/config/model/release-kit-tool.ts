import type { KitTool } from '@microeinhundert/kit-foundation';

/**
 * release-kit as the configuration machinery of `@microeinhundert/kit-foundation` names it in its messages: a Project's
 * `release.config.ts`, which every subcommand loads from the path `--config` names and `release-kit plan` checks. A
 * release configuration has no constructors and no `extend` chain, so their wording is never used.
 */
export const RELEASE_KIT_TOOL: KitTool = {
  checkCommand: 'release-kit plan --config <path>',
  configName: 'release.config',
  configNoun: 'release configuration',
  constructorNoun: 'target kind',
  entryNoun: 'target',
  missingConfigFix: (candidates) => {
    return `Create ${candidates.typescript} with \`export default defineConfig({ name, targets, lanes, verify })\`, \`defineConfig\` from \`@microeinhundert/release-kit\`.`;
  },
  name: 'release-kit',
  tightenings: 'keep what it extends',
};

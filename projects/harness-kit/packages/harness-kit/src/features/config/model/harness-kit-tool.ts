import type { KitTool } from '@microeinhundert/kit-foundation';

/**
 * harness-kit as the configuration machinery of `@microeinhundert/kit-foundation` names it in its messages: its
 * `harness.config.ts` or `harness.config.json`, checked by `harness-kit config check`, whose entries configure
 * Policies.
 */
export const HARNESS_KIT_TOOL: KitTool = {
  checkCommand: 'harness-kit config check',
  configName: 'harness.config',
  configNoun: 'harness configuration',
  constructorNoun: 'Policy constructor',
  entryNoun: 'Policy',
  missingConfigFix: (candidates) => {
    return `Create ${candidates.typescript} (\`export default defineConfig({ policies: [] })\` with \`defineConfig\` from \`@microeinhundert/harness-kit\`) or ${candidates.json}, or point harness-kit elsewhere: \`--config <path>\` names a configuration file, and \`--root <folder>\` the project folder that \`settings\` and \`config check\` search instead of the repository root of \`CLAUDE_PROJECT_DIR\` or the working directory.`;
  },
  name: 'harness-kit',
  tightenings: 'add Policies, narrow their allows, close their fail modes, lengthen their timeouts, ask about the commands the guards cannot resolve and add a log of them',
};

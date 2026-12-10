import type { KitTool } from '@microeinhundert/kit-foundation';

/**
 * workspace-checks as the configuration machinery of `@microeinhundert/kit-foundation` names it in its messages: its
 * `workspace-checks.config.ts` or `workspace-checks.config.json`, checked by `workspace-checks config check`, whose
 * entries configure Checks.
 */
export const WORKSPACE_CHECKS_TOOL: KitTool = {
  checkCommand: 'workspace-checks config check',
  configName: 'workspace-checks.config',
  configNoun: 'workspace-checks configuration',
  constructorNoun: 'Check constructor',
  entryNoun: 'Check',
  missingConfigFix: (candidates) => {
    return `Create ${candidates.typescript} (\`export default defineConfig({ checks: [] })\` with \`defineConfig\` from \`@microeinhundert/workspace-checks\`) or ${candidates.json}, or point workspace-checks elsewhere: \`--config <path>\` names a configuration file, and \`--root <folder>\` the repository root to search instead of the one of the working directory.`;
  },
  name: 'workspace-checks',
  tightenings: 'add Checks and keep the options of the ones it extends',
};

import type { KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * A tool the foundation's tests work for, which is none of the repository's kits.
 */
export const DEMO_TOOL: KitTool = {
  checkCommand: 'demo-kit config check',
  configName: 'demo.config',
  configNoun: 'demo configuration',
  constructorNoun: 'rule constructor',
  entryNoun: 'rule',
  missingConfigFix: (candidates) => {
    return `Create ${candidates.typescript} or ${candidates.json}.`;
  },
  name: 'demo-kit',
  tightenings: 'add rules and narrow their allows',
};

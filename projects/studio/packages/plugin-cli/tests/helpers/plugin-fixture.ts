import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Struct } from 'effect';

/**
 * The smallest bound plugin with a skill linking to one guide.
 */
const PLUGIN_FILES = {
  '.app.json': {
    apps: {
      example: {
        id: 'app_example',
      },
    },
  },
  '.codex-plugin/plugin.json': {
    name: 'example',
    version: '1.0.0',
  },
  'plugin.json': {
    name: 'example',
    version: '1.0.0',
  },
  'skills/example/references/work.md': '# Saved work\n[Back](../SKILL.md#router)',
  'skills/example/SKILL.md': '---\nname: example\ndescription: An example skill\n---\n# Router\n[Work](references/work.md#saved-work)',
} as const satisfies FileTree;

/**
 * Creates a valid plugin, replacing or adding only the files a scenario changes.
 */
export const pluginFixture = (overrides: FileTree = {}) => {
  return temporaryDirectory(Struct.assign(PLUGIN_FILES, overrides));
};

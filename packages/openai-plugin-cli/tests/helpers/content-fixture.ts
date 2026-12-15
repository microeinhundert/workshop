import { type Schema, Struct } from 'effect';

import type { PackageEntry } from '#src/features/plugin/model/plugin-snapshot.ts';
import { MCP_PLUGIN_FILES, PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { mcpPluginSnapshot, type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * A manifest field of a content path, as a scenario sets it.
 */
export type Fields = {
  readonly [Key in string]: Schema.Json;
};

/**
 * The files of a scenario by path.
 */
export type Files = {
  readonly [Key in string]: SnapshotContent;
};

/**
 * A plugin of the compatibility layout: the codex manifest with the given fields in place of its content paths, plus
 * the given files and entries.
 */
export const codexPlugin = (fields: Fields, files: Files = {}, extra: readonly PackageEntry[] = []) => {
  return snapshotOf(
    {
      '.codex-plugin/plugin.json': Struct.assign(Struct.omit(PLUGIN_FILES['.codex-plugin/plugin.json'], ['apps', 'skills']), fields),
      ...files,
    },
    extra,
  );
};

/**
 * The files of the example skill.
 */
export const SKILL_FILES = {
  'skills/example/references/work.md': PLUGIN_FILES['skills/example/references/work.md'],
  'skills/example/SKILL.md': PLUGIN_FILES['skills/example/SKILL.md'],
};

/**
 * The portable plugin whose manifest holds the given OpenAI fields.
 */
export const portableWith = (openai: Fields) => {
  return mcpPluginSnapshot({
    'plugin.json': {
      ...MCP_PLUGIN_FILES['plugin.json'],
      extensions: {
        'com.openai': Struct.assign(MCP_PLUGIN_FILES['plugin.json'].extensions['com.openai'], openai),
      },
    },
  });
};

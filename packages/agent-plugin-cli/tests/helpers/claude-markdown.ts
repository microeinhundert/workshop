import { Effect, type Schema } from 'effect';

import { checkMarkdownComponents, type MarkdownKind } from '#src/features/claude/model/markdown-components.ts';
import { briefOf } from '#tests/helpers/claude-check.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * Checks one kind of Markdown component of a plugin of the given files whose manifest holds the given fields.
 */
export const check = (
  kind: MarkdownKind,
  files: {
    readonly [path: string]: SnapshotContent;
  },
  manifest: Schema.JsonObject = {},
) => {
  return Effect.map(snapshotOf(files), (snapshot) => {
    const result = checkMarkdownComponents(snapshot, manifest, kind);

    return {
      brief: briefOf(result.diagnostics),
      names: result.names,
    };
  });
};

/**
 * A document with the front matter every component needs.
 */
export const DESCRIBED = '---\ndescription: Does a thing\n---\nBody';

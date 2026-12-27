import { Array, Effect, type Schema } from 'effect';

import { submissionDiagnostics } from '#src/features/claude/model/submission-rules.ts';
import { briefOf } from '#tests/helpers/claude-check.ts';
import { pngBytes } from '#tests/helpers/image-bytes.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * A README of 40 words, the least a submission needs.
 */
export const README = Array.join(
  Array.makeBy(40, (index) => {
    return `word${index}`;
  }),
  ' ',
);

/**
 * The icon file the submission rules look for.
 */
export const ICON = '.claude-plugin/icon.png';

/**
 * The brief diagnostics of the submission rules for a plugin of the given files whose manifest holds the given fields,
 * with a README and a license unless the files replace them.
 */
export const submit = (
  files: {
    readonly [path: string]: SnapshotContent;
  },
  manifest: Schema.JsonObject = {},
  remote = false,
) => {
  return Effect.map(
    snapshotOf({
      [ICON]: pngBytes(512, 512),
      LICENSE: 'MIT',
      'README.md': README,
      ...files,
    }),
    (snapshot) => {
      return briefOf(
        submissionDiagnostics({
          json: manifest,
          remote,
          snapshot,
        }),
      );
    },
  );
};

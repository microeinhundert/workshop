import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Effect, type Schema, String } from 'effect';

import { submissionDiagnostics } from '#src/features/claude/model/submission-rules.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual } from '#tests/helpers/claude-check.ts';
import { pngBytes, svgBytes } from '#tests/helpers/image-bytes.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';
import { jpegBytes } from '#tests/helpers/raster-bytes.ts';

/**
 * A README of 40 words, the least a submission needs.
 */
const README = Array.join(
  Array.makeBy(40, (index) => {
    return `word${index}`;
  }),
  ' ',
);

/**
 * The icon file the submission rules look for.
 */
const ICON = '.claude-plugin/icon.png';

/**
 * The brief diagnostics of the submission rules for a plugin of the given files whose manifest holds the given fields,
 * with a README and a license unless the files replace them.
 */
const submit = (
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

/**
 * The bytes of a PNG header padded to the given size.
 */
const paddedPng = (size: number) => {
  const bytes = new Uint8Array(size);
  bytes.set(pngBytes(512, 512));

  return bytes;
};

describe('Submission rules (icon)', () => {
  describe('the icon', () => {
    it.effect('warns of a plugin without an icon', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          LICENSE: 'MIT',
          'README.md': README,
        });

        assert.deepStrictEqual(
          briefOf(
            submissionDiagnostics({
              json: {},
              remote: false,
              snapshot,
            }),
          ),
          [`warning icon_missing ${CLAUDE_MANIFEST}`],
        );
      });
    });

    it.effect('finds the icon in each usual place, a JPEG included', () => {
      return Effect.gen(function* () {
        const assets = yield* snapshotOf({
          'assets/icon.jpg': jpegBytes(600, 600),
          LICENSE: 'MIT',
          'README.md': README,
        });

        const broken = yield* snapshotOf({
          'assets/icon.jpeg': jpegBytes(600, 500),
          LICENSE: 'MIT',
          'README.md': README,
        });

        assert.deepStrictEqual(
          submissionDiagnostics({
            json: {},
            remote: false,
            snapshot: assets,
          }),
          [],
        );
        assert.deepStrictEqual(
          briefOf(
            submissionDiagnostics({
              json: {},
              remote: false,
              snapshot: broken,
            }),
          ),
          ['warning icon_raster_image_not_square assets/icon.jpeg'],
        );
      });
    });

    it.effect('reads the icon the manifest names, relative to the plugin', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          submit(
            {
              'img/logo.jpg': jpegBytes(1024, 1024),
            },
            {
              icon: './img/logo.jpg',
            },
          ),
          [],
        );
        yield* expectEqual(
          submit(
            {},
            {
              icon: './img/nope.png',
            },
          ),
          [`warning icon_not_found ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          submit(
            {},
            {
              icon: '../outside.png',
            },
          ),
          [`warning icon_not_found ${CLAUDE_MANIFEST}`],
        );
      });
    });

    it.effect('warns of an icon that is no PNG or JPEG file', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          submit(
            {
              'logo.svg': svgBytes(512, 512),
            },
            {
              icon: './logo.svg',
            },
          ),
          ['warning icon_format_unsupported logo.svg'],
        );
        yield* expectEqual(
          submit(
            {
              'logo.JPEG': jpegBytes(512, 512),
            },
            {
              icon: './logo.JPEG',
            },
          ),
          [],
        );
      });
    });

    it.effect('warns of an icon above 2 MB', () => {
      return expectEqual(
        submit({
          [ICON]: paddedPng(ByteSize.toNumberUnsafe(ByteSize.mebibytes(3))),
        }),
        [`warning icon_too_large ${ICON}`],
      );
    });

    it.effect('warns of an icon that is not square or outside 512 to 2048 pixels', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          submit({
            [ICON]: pngBytes(512, 600),
          }),
          [`warning icon_raster_image_not_square ${ICON}`],
        );
        yield* expectEqual(
          submit({
            [ICON]: pngBytes(256, 256),
          }),
          [`warning icon_size_out_of_range ${ICON}`],
        );
        yield* expectEqual(
          submit({
            [ICON]: pngBytes(2049, 2049),
          }),
          [`warning icon_size_out_of_range ${ICON}`],
        );
        yield* expectEqual(
          submit({
            [ICON]: pngBytes(2048, 2048),
          }),
          [],
        );
        yield* expectEqual(
          submit({
            [ICON]: pngBytes(40, 40),
          }),
          [`warning icon_raster_image_dimensions_too_small ${ICON}`],
        );
        yield* expectEqual(
          submit({
            [ICON]: pngBytes(5000, 5000),
          }),
          [`warning icon_raster_image_dimensions_too_large ${ICON}`],
        );
      });
    });

    it.effect("warns of an icon whose bytes are not its extension's format", () => {
      return Effect.gen(function* () {
        const mismatch = yield* submit({
          [ICON]: jpegBytes(512, 512),
        });

        const garbage = yield* submit({
          [ICON]: new Uint8Array([1, 2, 3]),
        });

        assert.deepStrictEqual(mismatch, [`warning icon_raster_image_extension_content_mismatch ${ICON}`]);
        assert.strictEqual(garbage.length, 1);
        assert.isTrue(String.startsWith(garbage[0] ?? '', 'warning icon_'));
      });
    });
  });
});

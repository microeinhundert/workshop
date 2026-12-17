import { HtmlFiles } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Record } from 'effect';
import { strFromU8, strToU8, unzipSync } from 'fflate';

import { savedFile } from '#src/features/results/client/image-archive.ts';

/**
 * An image read from its download, whose bytes are its name.
 */
const image = (name: string) => {
  return {
    bytes: strToU8(name),
    name,
    type: 'image/png',
  };
};

describe('Image archive', () => {
  it.effect('saves a single image as itself, under its own name and type', () => {
    return Effect.gen(function* () {
      const file = savedFile([image('studio-draft-first.png')]);

      const bytes = yield* HtmlFiles.readAsBytes(file);

      assert.strictEqual(file.name, 'studio-draft-first.png');
      assert.strictEqual(file.type, 'image/png');
      assert.strictEqual(strFromU8(bytes), 'studio-draft-first.png');
    });
  });

  it.effect('saves several images as one ZIP archive that holds each under its own name', () => {
    return Effect.gen(function* () {
      const file = savedFile([image('studio-draft-first.png'), image('studio-draft-third.webp')]);

      const bytes = yield* HtmlFiles.readAsBytes(file);
      const entries = unzipSync(bytes);

      assert.strictEqual(file.name, 'studio-images.zip');
      assert.strictEqual(file.type, 'application/zip');
      assert.deepStrictEqual(
        Record.map(entries, (entry) => {
          return strFromU8(entry);
        }),
        {
          'studio-draft-first.png': 'studio-draft-first.png',
          'studio-draft-third.webp': 'studio-draft-third.webp',
        },
      );
    });
  });
});

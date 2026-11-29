import { Script } from 'node:vm';

import { LookupTable } from '@studio/effect-kit';
import { Effect, FileSystem, MutableRef, Option, Path, pipe, type Schema, String } from 'effect';

/**
 * Image and text items the shipped plugin forwarding block emits to the host interface.
 */
export interface ForwardedImages {
  readonly images: readonly Schema.Json[];
  readonly texts: readonly Schema.Json[];
}

/**
 * Executes the shipped forwarding block with the host's image and text sinks, keeping pixels out of the text sink.
 */
const emitImages = (source: string, result: Schema.Json): ForwardedImages => {
  const images = MutableRef.make<readonly Schema.Json[]>([]);
  const texts = MutableRef.make<readonly Schema.Json[]>([]);
  new Script(source).runInNewContext(
    {
      image: (block: Schema.Json) => {
        MutableRef.set(images, [...MutableRef.get(images), block]);
      },
      result,
      text: (value: Schema.Json) => {
        MutableRef.set(texts, [...MutableRef.get(texts), value]);
      },
    },
    {
      timeout: 1000,
    },
  );

  return {
    images: MutableRef.get(images),
    texts: MutableRef.get(texts),
  };
};

/**
 * The executable forwarding blocks distributed in the plugin, selected by their operation.
 */
const FORWARDING_BLOCKS = LookupTable.make({
  generation: /```javascript\n([\s\S]*?)\n```/u,
  references: /## Saved reference pixels[\s\S]*?```javascript\n([\s\S]*?)\n```/u,
});

/**
 * Loads and runs the exact JavaScript block distributed in the plugin, on either a full or projected tool result.
 */
export const forwardImages = Effect.fn('forwardImages')(function* (result: Schema.Json, kind: typeof FORWARDING_BLOCKS.keys.Type = 'generation') {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const guide = yield* fileSystem.readFileString(path.resolve('../plugin/skills/flux-person-compose-studio/references/image-inspection.md'));
  const match = yield* pipe(guide, String.match(LookupTable.get(FORWARDING_BLOCKS, kind)), Effect.fromOption);
  const source = yield* Effect.fromOption(Option.fromUndefinedOr(match[1]));

  return emitImages(source, result);
});

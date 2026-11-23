import { Script } from 'node:vm';

import { Effect, FileSystem, MutableRef, Option, Path, type Schema, String } from 'effect';

/**
 * Image and text items the shipped plugin forwarding block emits to the host interface.
 */
export interface ForwardedInspection {
  readonly images: readonly Schema.Json[];
  readonly texts: readonly Schema.Json[];
}

/**
 * Executes the shipped forwarding block with the host's image and text sinks, keeping pixels out of the text sink.
 */
const emitInspection = (source: string, result: Schema.Json): ForwardedInspection => {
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
 * Loads and runs the exact JavaScript block distributed in the plugin, on either a full or projected tool result.
 */
export const forwardInspection = Effect.fn('forwardInspection')(function* (result: Schema.Json) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const guide = yield* fileSystem.readFileString(path.resolve('../plugin/skills/flux-person-compose-studio/references/image-inspection.md'));
  const match = yield* Effect.fromOption(String.match(/```javascript\n([\s\S]*?)\n```/u)(guide));
  const source = yield* Effect.fromOption(Option.fromUndefinedOr(match[1]));

  return emitInspection(source, result);
});

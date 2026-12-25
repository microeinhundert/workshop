import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { groupsOf } from '#tests/helpers/cpp-text.ts';

/**
 * The project's glossary, from this file.
 */
const GLOSSARY = ['..', '..', '..', '..', 'GLOSSARY.md'];

/**
 * The list of the channels in the glossary's entry of the Desk: the rest of the sentence `Its channels are …`.
 */
const CHANNEL_LIST = /^\*\*Desk\*\*:\n.*?\bIts channels are (?<list>[^.]+)\./gmu;

/**
 * The text of the project's glossary.
 */
export const glossaryText = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, ...GLOSSARY));
});

/**
 * A channel of the glossary's list by the name the stage's enum gives it: `the **Pixel lines**` is `PixelLines`, and
 * `the **Show**'s state` is `Show`.
 */
const enumName = (listed: string) => {
  return pipe(listed, String.replace(/^the /u, ''), String.replace(/['’]s state$/u, ''), String.pascalCase);
};

/**
 * The channels the glossary's entry of the Desk lists, by the names of the stage's enum: none where it has no such
 * list.
 */
const listedChannels = (glossary: string) => {
  return Array.flatMap(groupsOf(glossary, CHANNEL_LIST), ({ list = '' }) => {
    return Array.map(String.split(list, /, | and /u), enumName);
  });
};

/**
 * Where the glossary's list of the Desk's channels and the names of the stage's enum differ, each channel named.
 */
export const channelDifferences = (glossary: string, channels: readonly string[]) => {
  const listed = listedChannels(glossary);

  return [
    ...Array.map(Array.difference(channels, listed), (channel) => {
      return `the glossary’s Desk leaves out the channel ${channel}`;
    }),
    ...Array.map(Array.difference(listed, channels), (channel) => {
      return `the stage’s Desk has no channel ${channel}, which the glossary names`;
    }),
  ];
};

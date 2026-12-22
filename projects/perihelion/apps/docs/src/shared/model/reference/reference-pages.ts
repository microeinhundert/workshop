import { encodeJson, type GeneratedPage } from '@microeinhundert/docs/generators';
import { STAGE_FUNCTIONS } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, Option } from 'effect';

import type { CommandLine } from '#src/shared/model/command-line.ts';
import { remoteCommandLinePage } from '#src/shared/model/reference/command-line-page.ts';
import { functionPage, functionSlug } from '#src/shared/model/reference/function-page.ts';

/**
 * The folder below `content/docs/` the reference pages are written into, which only the build writes.
 */
export const REFERENCE_FOLDER = 'reference';

/**
 * The pages of the functions that take a command, or of those that only answer, in the order of the client's list.
 */
const functionSlugs = (takeCommand: boolean) => {
  const chosen = Array.filter(STAGE_FUNCTIONS, ({ takes }) => {
    return Option.isSome(takes) === takeCommand;
  });

  return Array.map(chosen, ({ name }) => {
    return functionSlug(name);
  });
};

/**
 * The reference pages: one per function of the stage actor, generated from the schemas of the stage's client, and the
 * command line's, from the commands the stage's printer prints, with the folder's `meta.json`, which makes the folder
 * the sidebar's API reference tab, apart from the guides.
 */
export const referencePages = Effect.fn('referencePages')(function* (commandLine: CommandLine) {
  const functions = yield* Effect.forEach(STAGE_FUNCTIONS, functionPage, {
    concurrency: 1,
  });

  const commandLinePage = yield* remoteCommandLinePage(commandLine);

  const meta = yield* encodeJson({
    description: 'Every command, field and range',
    pages: ['---Commands---', ...functionSlugs(true), '---State---', ...functionSlugs(false), '---Shell---', 'command-line'],
    root: true,
    title: 'API reference',
  });

  const metaPage: GeneratedPage = {
    file: `${REFERENCE_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [...functions, commandLinePage, metaPage];
});

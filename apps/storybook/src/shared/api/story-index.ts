import { PROCESS_GRACE, runTool, ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Path, pipe, Record, Result, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { StoryIdSchema } from '#src/shared/model/story-id.ts';

/**
 * How long Storybook may take to list the stories: it reads the files of every contributor.
 */
const INDEX_DEADLINE = Duration.minutes(2);

/**
 * Storybook's list of what it shows: the stories, their `.test()`s and the docs pages.
 */
const StoryIndexSchema = Schema.Struct({
  entries: Schema.Record(
    Schema.String,
    Schema.Struct({
      id: StoryIdSchema,
      subtype: Schema.optionalKey(Schema.String),
      type: Schema.String,
    }),
  ),
});

/**
 * The list read from the text of its file.
 */
const decodeStoryIndex = Schema.decodeEffect(Schema.fromJsonString(StoryIndexSchema));

/**
 * Has the Storybook in the folder `host` write its list into a file, with nothing sent.
 */
const writeIndex = Effect.fn('writeIndex')(function* (host: string, file: string) {
  const { exitCode, output } = yield* runTool(
    'storybook index',
    ChildProcess.make('storybook', ['index', '--output-file', file], {
      cwd: host,
      env: {
        STORYBOOK_DISABLE_TELEMETRY: '1',
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    INDEX_DEADLINE,
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `storybook index ended with exit code ${exitCode}.`,
      output,
    });
  }
});

/**
 * The id of every story shown by the Storybook whose `.storybook/` is in the folder `host`, read from the stories' own
 * files: Storybook lists them without building anything. A `.test()` of a story and a docs page are none.
 */
export const indexedStoryIds = Effect.fn('indexedStoryIds')(function* (host: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const file = path.join(folder, 'index.json');

  yield* writeIndex(host, file);

  const { entries } = yield* Effect.flatMap(fileSystem.readFileString(file), decodeStoryIndex);

  return pipe(
    Record.values(entries),
    Array.filterMap(({ id, subtype, type }) => {
      if (type === 'story' && subtype !== 'test') {
        return Result.succeed(id);
      }

      return Result.failVoid;
    }),
  );
}, Effect.scoped);

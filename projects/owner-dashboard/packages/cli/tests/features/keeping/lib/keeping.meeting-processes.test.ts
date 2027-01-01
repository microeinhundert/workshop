import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Context, Effect, FileSystem, Option, Path, Schema, String, Struct } from 'effect';

import { Allow, BlockStop } from '#src/features/keeping/model/hook-call.ts';
import { answered } from '#tests/helpers/harness-question.ts';

/**
 * An issue that a session has closed, in a harness that does not say which call it was.
 */
const CLOSED = {
  hook_event_name: 'PostToolUse',
  session_id: 'baker',
  tool_input: {
    command: 'gh issue close 7',
  },
  tool_name: 'Bash',
};

/**
 * The end of a turn of the session.
 */
const TURN_END = {
  hook_event_name: 'Stop',
  session_id: 'baker',
  stop_hook_active: false,
};

/**
 * Runs what a session does on a machine that knows the page of the owner.
 */
const onMachine = Effect.fnUntraced(function* <Value, Failure, Services>(run: Effect.Effect<Value, Failure, Services>) {
  const home = yield* temporaryDirectory({
    '.config/owner-dashboard/page': '00000000-0000-4000-8000-000000000001',
  });

  return yield* run.pipe(
    withEnvironment({
      HOME: home,
    }),
  );
});

layer(NodeServices.layer)('Processes of one session that meet', (it) => {
  it.effect('keep two calls apart that the harness does not name', () => {
    return onMachine(
      Effect.gen(function* () {
        yield* answered(CLOSED);
        yield* answered({
          ...CLOSED,
          tool_input: {
            command: 'gh pr create --fill',
          },
        });

        const decision = yield* answered(TURN_END);
        const { reason } = yield* Effect.fromOption(Option.liftPredicate(decision, Schema.is(BlockStop)));

        assert.include(reason, 'an issue was closed');
        assert.include(reason, 'pull request');
      }),
    );
  });

  it.effect('never show the end of a turn a file that is half written', () => {
    return onMachine(
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

        const slow = Struct.assign(fileSystem, {
          writeFileString: Effect.fnUntraced(function* (file: string, text: string) {
            yield* fileSystem.writeFileString(file, '');

            const meanwhile = yield* answered(TURN_END).pipe(Effect.orDie);

            assert.deepStrictEqual(meanwhile, Allow.make({}));
            yield* fileSystem.writeFileString(file, text);
          }, Effect.provideContext(services)),
        });

        yield* answered(CLOSED).pipe(Effect.provideService(FileSystem.FileSystem, slow));

        const decision = yield* answered(TURN_END);

        assert.isTrue(Schema.is(BlockStop)(decision));
      }),
    );
  });

  it.effect('never bring back what the end of a turn has told, where a write reads it at the same time', () => {
    return onMachine(
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

        const overtaken = Struct.assign(fileSystem, {
          readFileString: Effect.fnUntraced(function* (file: string) {
            const text = yield* fileSystem.readFileString(file);

            if (!String.endsWith(file, '/page')) {
              yield* answered(TURN_END).pipe(Effect.orDie);
            }

            return text;
          }, Effect.provideContext(services)),
        });

        yield* answered({
          ...CLOSED,
          tool_input: {
            command: 'gh pr create --fill && gh issue close 7',
          },
        });
        yield* answered({
          ...CLOSED,
          tool_input: {
            ops: [
              {
                op: 'update',
                path: 'streams/bread',
              },
            ],
            slug: '00000000-0000-4000-8000-000000000001',
          },
          tool_name: 'mcp__artifacts__db_write',
        }).pipe(Effect.provideService(FileSystem.FileSystem, overtaken));

        const decision = yield* answered(TURN_END);

        assert.deepStrictEqual(decision, Allow.make({}));
      }),
    );
  });

  it.effect('go on where another has taken a call first', () => {
    return onMachine(
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const late = Struct.assign(fileSystem, {
          readFileString: (file: string) => {
            if (String.endsWith(file, '/page')) {
              return fileSystem.readFileString(file);
            }

            return Effect.andThen(fileSystem.remove(file), fileSystem.readFileString(file));
          },
        });

        yield* answered(CLOSED);

        const decision = yield* answered(TURN_END).pipe(Effect.provideService(FileSystem.FileSystem, late));

        assert.deepStrictEqual(decision, Allow.make({}));
      }),
    );
  });
});

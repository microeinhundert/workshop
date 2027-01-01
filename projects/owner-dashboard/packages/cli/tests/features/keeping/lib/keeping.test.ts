import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type FileTree, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, Schema, String } from 'effect';

import { BlockStop } from '#src/features/keeping/model/hook-call.ts';
import { answered } from '#tests/helpers/harness-question.ts';

/**
 * An invented ID of the owner's page.
 */
const PAGE_ID = '00000000-0000-4000-8000-000000000001';

/**
 * A home folder that knows the page of the owner.
 */
const FOLLOWED = {
  '.config/owner-dashboard/page': PAGE_ID,
};

/**
 * A command of the shell that has succeeded.
 */
const shell = (command: string, id: string, session = 'baker') => {
  return {
    hook_event_name: 'PostToolUse',
    session_id: session,
    tool_input: {
      command,
    },
    tool_name: 'Bash',
    tool_use_id: id,
  };
};

/**
 * A write to the database of an artifact that has succeeded.
 */
const storing = (slug: string, ...paths: readonly string[]) => {
  return {
    hook_event_name: 'PostToolUse',
    session_id: 'baker',
    tool_input: {
      ops: Array.map(paths, (path) => {
        return {
          op: 'update',
          path,
        };
      }),
      slug,
    },
    tool_name: 'mcp__artifacts__db_write',
    tool_use_id: 'stored',
  };
};

/**
 * The end of a turn.
 */
const turnEnd = (session = 'baker') => {
  return {
    hook_event_name: 'Stop',
    session_id: session,
  };
};

/**
 * Reads why a turn is held.
 */
const decodeHold = Schema.decodeUnknownEffect(BlockStop);

/**
 * What a session is told after each of these calls, one after the other.
 */
const told = Effect.fnUntraced(function* (files: FileTree, calls: readonly Schema.JsonObject[]) {
  const home = yield* temporaryDirectory(files);

  const decisions = yield* Effect.forEach(calls, answered, {
    concurrency: 1,
  }).pipe(
    withEnvironment({
      HOME: home,
    }),
  );

  return Array.map(decisions, (decision) => {
    return decision._tag;
  });
});

layer(NodeServices.layer)('Keeping the Dashboard up to date', (it) => {
  it.effect.each([
    {
      calls: [shell('gh pr merge 12 --squash', 'one'), turnEnd(), turnEnd()],
      name: 'reminds at once, and holds the turn one time',
      says: ['Context', 'BlockStop', 'Allow'],
    },
    {
      calls: [shell('gh pr merge 12 --squash', 'one'), storing(PAGE_ID, 'merges/oven'), turnEnd()],
      name: 'lets a turn end that has stored what happened',
      says: ['Context', 'Allow', 'Allow'],
    },
    {
      calls: [shell('gh pr merge 12 --squash', 'one'), storing('00000000-0000-4000-8000-000000000002', 'merges/oven'), turnEnd()],
      name: 'does not take a write to another page for one',
      says: ['Context', 'Allow', 'BlockStop'],
    },
    {
      calls: [storing(PAGE_ID, 'streams/bread'), shell('gh issue close 7', 'one'), turnEnd()],
      name: 'holds what happened after the last write',
      says: ['Allow', 'Context', 'BlockStop'],
    },
    {
      calls: [shell('gh pr merge 12 --squash', 'one'), storing(PAGE_ID, 'sessions/baker'), turnEnd()],
      name: 'holds a merge though something else was stored',
      says: ['Context', 'Allow', 'BlockStop'],
    },
    {
      calls: [shell('gh issue close 7', 'one', 'miller'), turnEnd(), turnEnd('miller')],
      name: 'holds no session for what another did',
      says: ['Context', 'Allow', 'BlockStop'],
    },
    {
      calls: [shell('npm test', 'one'), turnEnd()],
      name: 'says nothing of what the owner does not see',
      says: ['Allow', 'Allow'],
    },
  ])('$name', ({ calls, says }) => {
    return Effect.gen(function* () {
      const tags = yield* told(FOLLOWED, calls);

      assert.deepStrictEqual(tags, says);
    });
  });

  it.effect('forgets of one call only what was stored', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory(FOLLOWED);

      const last = yield* Effect.forEach([shell('gh pr create --fill && gh issue close 7', 'one'), storing(PAGE_ID, 'streams/bread')], answered, {
        concurrency: 1,
        discard: true,
      }).pipe(
        Effect.andThen(answered(turnEnd())),
        withEnvironment({
          HOME: home,
        }),
      );

      const { reason } = yield* decodeHold(last);

      assert.include(reason, 'a pull request was opened');
      assert.notInclude(reason, 'an issue was closed');
    });
  });

  it.effect('knows a write from files too', () => {
    return Effect.gen(function* () {
      const written = {
        ...storing(PAGE_ID),
        tool_input: {
          files: [
            {
              path: 'log/merged-12',
            },
          ],
          slug: PAGE_ID,
        },
        tool_name: 'mcp__artifacts__db_write_files',
      };

      const tags = yield* told(FOLLOWED, [shell('gh pr merge 12', 'one'), written, turnEnd()]);

      assert.deepStrictEqual(tags, ['Context', 'Allow', 'Allow']);
    });
  });

  it.effect('leaves a machine alone that follows no Dashboard', () => {
    return Effect.gen(function* () {
      const tags = yield* told({}, [shell('gh pr merge 12', 'one'), turnEnd()]);

      assert.deepStrictEqual(tags, ['Allow', 'Allow']);
    });
  });

  it.effect('says that the address is wrong, and does not fall silent', () => {
    return Effect.gen(function* () {
      const failure = yield* told(
        {
          '.config/owner-dashboard/page': 'no address',
        },
        [turnEnd()],
      ).pipe(Effect.flip);

      assert.propertyVal(failure, '_tag', 'CommandRefused');
    });
  });

  it.effect('loses nothing and never fails where calls, writes and the end of a turn meet', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory(FOLLOWED);

      const calls = Array.flatMap(Array.range(1, 40), (turn) => {
        return [shell('gh issue close 7', `call-${turn}`), turnEnd()];
      });

      const meeting = yield* Effect.forEach(calls, answered, {
        concurrency: 'unbounded',
      }).pipe(
        withEnvironment({
          HOME: home,
        }),
      );

      const last = yield* answered(turnEnd()).pipe(
        withEnvironment({
          HOME: home,
        }),
      );

      const holds = Array.filter([...meeting, last], Schema.is(BlockStop));

      assert.isAbove(holds.length, 0);

      Array.forEach(holds, ({ reason }) => {
        assert.include(reason, 'an issue was closed');
      });
    });
  });

  it.effect('names everything that happened, each once, though the calls ended at the same time', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory(FOLLOWED);

      const last = yield* Effect.forEach([shell('gh pr create', 'one'), shell('gh issue close 7', 'two'), shell('gh issue close 8', 'three')], answered, {
        concurrency: 'unbounded',
        discard: true,
      }).pipe(
        Effect.andThen(answered(turnEnd())),
        withEnvironment({
          HOME: home,
        }),
      );

      const { reason } = yield* decodeHold(last);
      const happened = String.replace(reason, /^.*: /u, '');

      assert.sameMembers(String.split(happened, '; '), ['a pull request was opened', 'an issue was closed or opened again']);
    });
  });
});

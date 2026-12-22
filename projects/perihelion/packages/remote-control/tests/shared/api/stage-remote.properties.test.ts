import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Effect, Option, Predicate, type Schema, SchemaAST, String } from 'effect';

import { UnrealView } from '#src/shared/api/unreal-view.ts';
import type { ControlSource } from '#src/shared/model/programmer-channel.ts';
import { RemoteAnswerUnreadable } from '#src/shared/model/remote-control-failures.ts';
import type { StageProperty } from '#src/shared/model/stage-object.ts';
import type { StageView } from '#src/shared/model/stage-view.ts';
import { missingAt, mistypedAt, unexpectedAt } from '#tests/helpers/schema-issues.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { sessionQuotes } from '#tests/helpers/session-quotes.ts';
import { againstRemote, STAGE } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * Answers to a read of a property that hold no value of it the client can read (none, an unknown View, seconds past the
 * Score), with the failure each reads to.
 */
const UNREADABLE_PROPERTIES: readonly {
  readonly answer: Schema.Json;
  readonly message: string;
  readonly property: StageProperty;
}[] = [
  {
    answer: {},
    message: String.concat('Remote Control answered View with a body the client cannot read: ', missingAt(['View'])),
    property: 'View',
  },
  {
    answer: {
      View: 'Balcony',
    },
    message: String.concat('Remote Control answered View with a body the client cannot read: ', mistypedAt(['View'], SchemaAST.toEncoded(UnrealView.ast))),
    property: 'View',
  },
  {
    answer: {
      Seconds: 91,
    },
    message: String.concat('Remote Control answered Seconds with a body the client cannot read: ', unexpectedAt(['Seconds'], '0 to 90')),
    property: 'Seconds',
  },
];

/**
 * Whether a request reads a property.
 */
const isRead = (body: Option.Option<unknown>) => {
  return Option.exists(body, (value) => {
    return Predicate.hasProperty(value, 'access') && value.access === 'READ_ACCESS';
  });
};

describe('Stage remote property reads', () => {
  it.effect('reads a property of the stage’s state on the stage actor by its name, as the documented session did', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;

      const { requests, result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.readProperty('Seconds');
        },
        (request) => {
          if (isRead(request.body)) {
            return answered(200, session.readSeconds);
          }

          return answered(403);
        },
      );

      assert.deepStrictEqual(bodiesOf(requests), [
        {
          access: 'READ_ACCESS',
          objectPath: STAGE,
          propertyName: 'Seconds',
        },
      ]);
      assert.strictEqual(result, 31.25);
    });
  });

  it.effect('reads each property as the stage’s state holds it: the View and the control source by the client’s names', () => {
    return Effect.gen(function* () {
      const view = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.readProperty('View');
        },
        () => {
          return answered(200, {
            View: 'FrontRow',
          });
        },
      );

      const controlSource = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.readProperty('ControlSource');
        },
        () => {
          return answered(200, {
            ControlSource: 'Programmer',
          });
        },
      );

      const viewName: StageView = view.result;
      const source: ControlSource = controlSource.result;

      assert.deepStrictEqual([viewName, source], ['front-row', 'programmer']);
    });
  });

  it.effect.each(UNREADABLE_PROPERTIES)('fails with RemoteAnswerUnreadable where the answer holds no value of $property it can read', ({ answer, message, property }) => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote(
        (stageRemote) => {
          return Effect.result(stageRemote.readProperty(property));
        },
        () => {
          return answered(200, answer);
        },
      );

      assertFailure(
        result,
        RemoteAnswerUnreadable.make({
          message,
        }),
      );
    });
  });
});

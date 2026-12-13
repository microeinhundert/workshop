import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { captureEvent, withTags } from '#src/app/sentry.ts';
import { runWithSentry, sentText } from '#tests/helpers/recording-sentry.ts';

describe('sentry', () => {
  describe('captureEvent', () => {
    it.effect('sends an event built elsewhere, with its exceptions and frames as given, at the error level unless it names one', () => {
      return Effect.gen(function* () {
        const { sent, value } = yield* runWithSentry(
          captureEvent({
            exception: {
              values: [
                {
                  mechanism: {
                    handled: false,
                    type: 'widget.error',
                  },
                  stacktrace: {
                    frames: [
                      {
                        colno: 7,
                        function: 'render',
                        lineno: 12,
                      },
                    ],
                  },
                  type: 'TypeError',
                },
              ],
            },
          }).pipe(
            withTags({
              surface: 'widget',
            }),
          ),
        );

        assert.isTrue(Option.isSome(value));
        assert.isTrue(sentText(sent, '"type":"TypeError"'));
        assert.isTrue(sentText(sent, '"handled":false'));
        assert.isTrue(sentText(sent, '"function":"render"'));
        assert.isTrue(sentText(sent, '"level":"error"'));
        assert.isTrue(sentText(sent, '"surface":"widget"'));
      });
    });

    it.effect('sends the level an event names', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(
          captureEvent({
            level: 'warning',
            message: {
              formatted: 'slow render',
            },
          }),
        );

        assert.isTrue(sentText(sent, '"level":"warning"'));
      });
    });

    it.effect('does nothing without the layer', () => {
      return Effect.gen(function* () {
        const id = yield* captureEvent({});

        assert.isTrue(Option.isNone(id));
      });
    });
  });
});

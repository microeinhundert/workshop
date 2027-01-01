import { assert, describe, it } from '@effect/vitest';
import { StatusFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option, Schema } from 'effect';

import { EXAMPLE_NOW } from '#.storybook/example-moments.ts';
import { freshnessOf } from '#src/features/overview/model/freshness.ts';

describe('The status', () => {
  it.each([
    { checkedAt: '2026-04-15T06:31:00Z', isDoubtful: false },
    { checkedAt: '2026-04-15T06:29:00Z', isDoubtful: true },
  ])('is doubtful after three hours: $checkedAt', ({ checkedAt, isDoubtful }) => {
    const status = Option.getOrThrow(
      Schema.decodeOption(StatusFieldsSchema)({
        checkedAt,
      }),
    );

    assert.strictEqual(freshnessOf(status.checkedAt, EXAMPLE_NOW).isDoubtful, isDoubtful);
  });

  it('keeps what can be read of it', () => {
    const status = Schema.decodeUnknownOption(StatusFieldsSchema)({
      checkedAt: 'soon',
      line: {
        from: '2026-04-16T19:00:00Z',
        to: '2026-04-16T13:00:00Z',
      },
      usage: {
        note: 5,
        percent: 41,
      },
    });

    assert.deepStrictEqual(
      status,
      Option.some({
        checkedAt: Option.none(),
        line: Option.none(),
        usage: Option.some({
          note: Option.none(),
          percent: 41,
          resetsAt: Option.none(),
        }),
      }),
    );
  });
});

import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Effect, Schema } from 'effect';

import { plainView } from '#src/app/views/linked-view.ts';
import { withResultCard } from '#src/app/views/result-card-view.ts';
import { studioLinks } from '#src/app/views/studio-links.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import { pictureNote } from '#src/features/results/model/result-card-summary.ts';
import { generation } from '#tests/helpers/generation-records.ts';

/**
 * What the card of a result shows in the place of the picture of the given generation.
 */
const noteOnCardOf = Effect.fnUntraced(function* (subject: Generation) {
  const view = withResultCard(
    plainView({
      input: Schema.Unknown,
      run: () => {
        return Effect.succeed(subject);
      },
    }),
    (value) => {
      return [value];
    },
  );

  const { card } = yield* view.present(
    {
      facts: [],
      value: subject,
    },
    studioLinks('https://studio.example'),
  );

  const image = yield* firstOf(card.images);

  return pictureNote(image);
});

describe('The note of a result card whose submission did not finish', () => {
  it.effect('says that nothing was sent to BFL for a submission that never left Studio', () => {
    return Effect.gen(function* () {
      const note = yield* noteOnCardOf(generation('Submitting').notSent());

      assert.strictEqual(note, 'Nothing was sent to BFL; submit again.');
    });
  });

  it.effect('warns against a paid resubmission for a submission whose outcome is uncertain', () => {
    return Effect.gen(function* () {
      const note = yield* noteOnCardOf(generation('Submitting').uncertain());

      assert.strictEqual(note, 'Submission outcome is uncertain. Do not submit again; check your BFL dashboard.');
    });
  });
});

import { Effect } from 'effect';
import { Command, Flag } from 'effect/cli';

import { reviewChange } from '#src/app/cli/review.ts';
import { storybookPlaces } from '#src/app/cli/storybook-places.ts';

/**
 * The revision a branch is compared with.
 */
const sinceFlag = Flag.String('since').pipe(Flag.withDescription('The branch, tag or commit whose changes since are shown'), Flag.withDefault('origin/main'));

/**
 * `review`: what a branch changes in how the parts and screens look, on Storybook's page for reviews.
 */
export const reviewCommand = Command.make(
  'review',
  {
    since: sinceFlag,
  },
  Effect.fn('reviewRepository')(function* ({ since }) {
    const { host, root } = yield* storybookPlaces;

    yield* reviewChange({
      host,
      root,
      since,
    });
  }),
).pipe(Command.withDescription('Show the stories of what this branch changes, on a page of this machine, until it is ended'));

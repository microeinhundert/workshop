import { assert, describe, it } from '@effect/vitest';
import { Option, Record, Struct } from 'effect';

import { EXAMPLE_NOW } from '#.storybook/example-moments.ts';
import { dashboardView } from '#src/app/dashboard-view.ts';
import { type Dashboard, LOADING_DASHBOARD } from '#src/app/dashboard.ts';
import { headlineWords } from '#src/features/overview/model/headline.ts';
import { Collection } from '#src/shared/model/collection.ts';
import { dashboardOf } from '#tests/helpers/invented-dashboard.ts';

/**
 * What only stands in the order, so that a list is not bare.
 */
const LATER = {
  later: {
    state: 'waiting',
  },
};

/**
 * What the top of the page says of a dashboard, and how far that can be trusted.
 */
const saidOf = (dashboard: Dashboard) => {
  const { headline, trust } = dashboardView(dashboard, EXAMPLE_NOW);

  return [headlineWords(headline), Option.map(trust, Struct.get('text'))];
};

describe('How far the page can be trusted', () => {
  it('says nothing for sure while one collection is missing', () => {
    const said = saidOf({
      ...dashboardOf({
        merges: LATER,
        tasks: LATER,
      }),
      log: Collection.Loading(),
    });

    assert.deepStrictEqual(said, ['Loading…', Option.none()]);
  });

  it('says that it did not load only where everything is lost', () => {
    const lost = Record.map(
      {
        ...LOADING_DASHBOARD,
      },
      () => {
        return Collection.Failed();
      },
    );

    const partlyLost = {
      ...lost,
      log: Collection.Loaded({
        documents: [],
      }),
    };

    assert.deepStrictEqual(saidOf(lost), ['The dashboard did not load', Option.some('Reload the page, signed in to your account.')]);
    assert.deepStrictEqual(saidOf(partlyLost), ['A part of the dashboard is missing', Option.some('A part of the dashboard could not be read. Reload the page.')]);
  });

  it('says of what is there when it was checked', () => {
    const said = saidOf(
      dashboardOf({
        merges: LATER,
        tasks: LATER,
      }),
    );

    assert.deepStrictEqual(said, ['Nothing for you right now', Option.some('No status yet.')]);
  });
});

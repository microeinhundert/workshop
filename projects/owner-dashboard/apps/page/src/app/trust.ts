import { type DateTime, Option } from 'effect';

import { type Dashboard, hasLost, isLoading, isLost } from '#src/app/dashboard.ts';
import { type Freshness, freshnessOf } from '#src/features/overview/model/freshness.ts';
import type { Status } from '#src/features/overview/model/status.ts';

/**
 * How far what the page shows can be trusted, as soon as there is anything to say about it.
 */
export const trustOf = (dashboard: Dashboard, status: Option.Option<Status>, now: DateTime.Zoned): Option.Option<Freshness> => {
  if (isLost(dashboard)) {
    return Option.some({
      isDoubtful: true,
      text: 'Reload the page, signed in to your account.',
    });
  }

  if (hasLost(dashboard)) {
    return Option.some({
      isDoubtful: true,
      text: 'A part of the dashboard could not be read. Reload the page.',
    });
  }

  if (isLoading(dashboard)) {
    return Option.none();
  }

  const checkedAt = Option.flatMap(status, ({ checkedAt: time }) => {
    return time;
  });

  return Option.some(freshnessOf(checkedAt, now));
};

import { type DateTime, Option } from 'effect';

import { isStale } from '#src/features/overview/model/status.ts';
import { agoWords } from '#src/shared/model/ago-words.ts';
import { momentWords } from '#src/shared/model/moment-words.ts';

/**
 * How far what the page shows can be trusted.
 */
export interface Freshness {
  /**
   * Whether the owner should not rely on it.
   */
  readonly isDoubtful: boolean;
  readonly text: string;
}

/**
 * How old what the page shows is.
 */
export const freshnessOf = (checkedAt: Option.Option<DateTime.Utc>, now: DateTime.Zoned): Freshness => {
  if (Option.isNone(checkedAt)) {
    return {
      isDoubtful: false,
      text: 'No status yet.',
    };
  }

  const isDoubtful = isStale(checkedAt.value, now);
  const checked = `Checked ${agoWords(checkedAt.value, now)}, at ${momentWords(checkedAt.value, now)}.`;

  return {
    isDoubtful,
    text: `${isDoubtful ? 'This may be out of date. ' : ''}${checked} I check every half hour while sessions work, and when you write to me.`,
  };
};

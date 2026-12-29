import { Option } from 'effect';

import type { PageScreen, StageKey } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * What differs from one failure to the next.
 */
interface FailureWords<Key extends StageKey> extends Pick<PageScreen<Key>, 'actions' | 'key' | 'title'> {
  /**
   * What the person can do, over the button that does it, and beside it what else there is to know, each in its lines.
   */
  readonly help: PageScreen<Key>['facts'];
  /**
   * What happened, in one sentence.
   */
  readonly what: string;
}

/**
 * The page of something that failed: what happened, what helps, and below it the one step on from there. The light is
 * out.
 */
export const failurePage = <const Key extends StageKey>({ actions, help, key, title, what }: FailureWords<Key>): PageScreen<Key> => {
  return {
    actions,
    caption: Option.none(),
    facts: help,
    key,
    kind: 'page',
    lead: [what],
    light: {
      kind: 'outline',
    },
    note: Option.none(),
    question: Option.none(),
    title,
    tone: 'plain',
  };
};

import { describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';

import { agentFile } from '#src/shared/lib/docs-llms.ts';
import { assertNothingLost, KEEPS_ITS_SOURCE } from '#tests/helpers/page-losses.ts';
import { RENDER_TIMEOUT, routeResponse } from '#tests/helpers/route-response.ts';

/**
 * Registers the check that the Markdown of every page, for agents, keeps what its
 * source holds, over the pages as the test run compiles them: for the shell's fixture,
 * which has a few pages and no built site. The pages number at least `minimumPages`.
 */
export const pageMarkdownSuite = (minimumPages: number) => {
  describe('The Markdown of every page, for agents', () => {
    it.effect(
      KEEPS_ITS_SOURCE,
      () => {
        return assertNothingLost(minimumPages, (page) => {
          return routeResponse(() => {
            return agentFile(`${page.url}.md`);
          }).pipe(Effect.map(Struct.get('text')));
        });
      },
      RENDER_TIMEOUT,
    );
  });
};

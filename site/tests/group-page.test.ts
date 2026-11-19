// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Exit, Option } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';
import { expect } from 'vite-plus/test';

import { Group } from '@/features/generations/ui/group';
import { NotFoundError } from '@/shared/model/errors';
import { groupStatusQuery } from '@/shared/rpc/studio-client';

import { finishedGroup } from './helpers/page-views.ts';
import { stubStudioWorker } from './helpers/studio-worker-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The Studio failure the Worker answers with when the group no longer exists.
 */
const GONE = NotFoundError.make({ message: 'This group no longer exists.' });

describe('Group page', () => {
  it.live('shows the saved group with the way back to the generations', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const address = { draft_id: 'draft', request_id: 'saved-group' };
      const view = render(createElement(Group, { address, hydration: groupStatusQuery.seed(address, finishedGroup(address)) }));
      yield* Effect.sleep('20 millis');
      expect([view.$('#group-summary')?.textContent, view.$('#notice')?.textContent, Option.fromNullishOr(view.$('main a')?.getAttribute('href')), WORKER.called()]).toStrictEqual([
        '1 images · 1 ready · 2k resolution',
        'Your group is ready.',
        Option.some('/generations'),
        [],
      ]);
      view.cleanup();
    });
  });

  it.live('reports why the group could not be loaded inside the page', () => {
    return Effect.gen(function* () {
      WORKER.serve({ GroupStatus: Exit.fail(GONE) });
      const address = { draft_id: 'draft', request_id: 'missing-group' };
      const view = render(createElement(Group, { address, hydration: [] }));
      yield* Effect.sleep('20 millis');
      expect([view.$('#page-notice')?.textContent, view.$('#group-summary'), view.$('footer') !== null]).toStrictEqual([GONE.message, null, true]);
      view.cleanup();
    });
  });
});

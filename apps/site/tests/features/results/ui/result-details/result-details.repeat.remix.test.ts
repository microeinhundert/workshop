// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { click, type ComponentView, renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { firstOf } from '@studio/test-kit/first-of.ts';
import { Array, DateTime, Effect, Exit, Option, Schema, Struct } from 'effect';
import { createElement } from 'remix/component';

import { PollOutcomeSchema, RepeatRequestSchema, SubmittedGenerationSummarySchema } from '#src/features/generations/model/generation-views.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { LineageLinkSchema } from '#src/features/results/model/result-views.ts';
import { ResultDetails } from '#src/features/results/ui/result-details/result-details.remix.tsx';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

/**
 * The Worker behind the page's Studio RPCs.
 */
const WORKER = stubStudioWorker();

/**
 * The address of the generation on the page.
 */
const ADDRESS = generationRef('draft', 'original');

/**
 * The detail page of the finished repeat.
 */
const REPEAT_PAGE = '/results/draft/repeat';

/**
 * The failure the Worker answers a repeat with when the test gave it no answer.
 */
const UNANSWERED = 'The stub has no answer for Repeat.';

/**
 * The repeat as the Worker answers its submission.
 */
const submittedRepeat = Schema.encodeEffect(SubmittedGenerationSummarySchema)(
  Generation.make({
    created: DateTime.makeUnsafe('2026-11-18'),
    draftId: DraftIdSchema.make('draft'),
    groupId: RequestIdSchema.make('group'),
    origin: 'repeat',
    repeatOf: ADDRESS.requestId,
    requestId: RequestIdSchema.make('repeat'),
    resolution: '2k',
    status: 'Pending',
  }),
);

/**
 * The polls of the repeat the Worker streams: still generating, then ready.
 */
const REPEAT_POLLS: readonly (typeof PollOutcomeSchema.Type)[] = [
  {
    draftId: DraftIdSchema.make('draft'),
    error: Option.none(),
    polling: {
      continuePolling: true,
    },
    progress: Option.none(),
    requestId: RequestIdSchema.make('repeat'),
    status: 'Generating',
  },
  {
    draftId: DraftIdSchema.make('draft'),
    polling: {
      continuePolling: false,
    },
    requestId: RequestIdSchema.make('repeat'),
    resolution: '2k',
    result: {
      available: true,
      downloadUrl: '/download/draft/repeat',
      mime: 'image/png',
      size: 2_097_152,
      viewUrl: REPEAT_PAGE,
    },
    status: 'Ready',
  },
];

/**
 * The polls of the repeat the Worker streams, encoded as it sends them.
 */
const repeatPolls = Effect.forEach(
  REPEAT_POLLS,
  (poll) => {
    return Schema.encodeEffect(PollOutcomeSchema)(poll);
  },
  {
    concurrency: 1,
  },
);

/**
 * Makes the Worker accept a repeat and stream its polls until it is ready.
 */
const serveRepeat = Effect.gen(function* () {
  const polls = yield* repeatPolls;
  const repeat = yield* submittedRepeat;

  WORKER.serve({
    GenerationProgress: polls,
    Repeat: Exit.succeed(repeat),
  });
});

/**
 * Renders the details of the image as the server seeded them, with the given links to related images, for the rest of the test.
 */
const renderDetails = (lineage: readonly (typeof LineageLinkSchema.Type)[] = []) => {
  return renderScoped(
    createElement(ResultDetails, {
      address: ADDRESS,
      hydration: resultInfoQuery.seed(ADDRESS, {
        ...finishedResult(ADDRESS),
        lineage,
      }),
    }),
  );
};

/**
 * Whether the page links to the finished repeat.
 */
const linksRepeat = (view: ComponentView) => {
  return view.$('#repeat-link') !== null;
};

describe('Repeating from the image details', () => {
  it.live('repeats the image and links to the repeat once it is ready', () => {
    return Effect.gen(function* () {
      yield* serveRepeat;
      const view = yield* renderDetails();

      yield* click(view, '#repeat', linksRepeat);

      assertSome(Option.fromNullishOr(view.$('#repeat-link')?.getAttribute('href')), REPEAT_PAGE);
      assert.strictEqual(view.$('#repeat-notice')?.textContent, 'The repeat is ready.');
    });
  });

  it.live('repeats the image it shows under a fresh request ID', () => {
    return Effect.gen(function* () {
      yield* serveRepeat;
      const view = yield* renderDetails();

      yield* click(view, '#repeat', linksRepeat);

      const repeats = yield* Effect.forEach(
        WORKER.payloads('Repeat'),
        (payload) => {
          return Schema.decodeUnknownEffect(RepeatRequestSchema)(payload);
        },
        {
          concurrency: 1,
        },
      );

      const repeat = yield* firstOf(repeats);
      assert.lengthOf(repeats, 1);
      assert.deepStrictEqual(Struct.pick(repeat, ['draftId', 'requestId']), ADDRESS);
      assert.notStrictEqual(repeat.repeatRequestId, ADDRESS.requestId);
    });
  });

  it.live('reports why a repeat failed inline', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderDetails();

      yield* click(view, '#repeat', (current) => {
        return current.$('#repeat-notice')?.textContent === UNANSWERED;
      });

      assert.strictEqual(view.$('#repeat-notice')?.textContent, UNANSWERED);
      assert.isNull(view.$('#repeat-link'));
    });
  });

  it.live('links to the image it repeats and to its group', () => {
    return Effect.gen(function* () {
      WORKER.serve({});

      const view = yield* renderDetails([
        {
          relation: 'repeatOf',
          url: '/results/draft/first',
        },
        {
          relation: 'group',
          url: '/groups/draft/group',
        },
      ]);

      yield* settled(() => {
        return view.$('#lineage-group') !== null;
      });

      const links = Array.map(['#lineage-repeatOf', '#lineage-group'], (selector) => {
        return [view.$(`${selector} span`)?.textContent, view.$(selector)?.getAttribute('href')];
      });

      assert.deepStrictEqual(links, [
        ['Open the image it repeats', '/results/draft/first'],
        ['Open its group', '/groups/draft/group'],
      ]);
    });
  });
});

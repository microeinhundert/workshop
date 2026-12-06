// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, Option } from 'effect';

import { WidgetAppCard } from '#src/app/ui/widget-app/widget-app-card.ts';
import { WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { SnapshotCardSchema } from '#src/features/snapshots/model/snapshot-card.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { EMPTY_DRAFT_CARD, SHARE_ALIKE_DRAFT_CARD } from '#tests/helpers/draft-cards.ts';

/**
 * A result card of a finished and a pending image.
 */
const GROUP_CARD = ResultCardSchema.make({
  images: [
    {
      detailsUrl: `${STUDIO_ORIGIN}/results/draft-1/request-1`,
      downloadUrl: `${STUDIO_ORIGIN}/download/draft-1/request-1`,
      draftId: DraftIdSchema.make('draft-1'),
      requestId: RequestIdSchema.make('request-1'),
      status: 'Ready',
    },
    {
      draftId: DraftIdSchema.make('draft-1'),
      requestId: RequestIdSchema.make('request-2'),
      status: 'Pending',
    },
  ],
});

/**
 * A snapshot card of a snapshot with its thumbnail and one without.
 */
const SNAPSHOT_CARD = SnapshotCardSchema.make({
  snapshots: [
    {
      id: SnapshotIdSchema.make('commons:1'),
      picture: {
        data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        mime: 'image/png',
      },
      title: 'Photo 1',
    },
    {
      id: SnapshotIdSchema.make('commons:2'),
      note: 'The preview of snapshot commons:2 could not be prepared.',
    },
  ],
});

/**
 * The card of a widget as a page draws it, hydrated in a document, with the messages it sends named `open-link`.
 */
const renderedCard = (card: Option.Option<typeof WidgetCard.Type>) => {
  return renderedSendingView((h, sent) => {
    return WidgetAppCard(h, {
      onChooseFiles: () => {
        return sent('choose-files');
      },
      onChooseMode: () => {
        return sent('choose-mode');
      },
      onOpenLink: () => {
        return sent('open-link');
      },
      props: {
        canUpload: true,
        card,
        upload: UploadStatusSchema.cases.Idle.make({}),
      },
    });
  });
};

layer(TestHost.layer())('Widget app card', (it) => {
  it.effect('draws the waiting line without accessibility violations', () => {
    return Effect.gen(function* () {
      const container = yield* renderedCard(Option.none());

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('draws a group of finished and pending images without accessibility violations', () => {
    return Effect.gen(function* () {
      const container = yield* renderedCard(
        Option.some(
          WidgetCard.ResultCard({
            card: GROUP_CARD,
          }),
        ),
      );

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('draws snapshots with and without a thumbnail without accessibility violations', () => {
    return Effect.gen(function* () {
      const container = yield* renderedCard(
        Option.some(
          WidgetCard.SnapshotCard({
            card: SNAPSHOT_CARD,
          }),
        ),
      );

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect.each([
    {
      card: EMPTY_DRAFT_CARD,
      draft: 'without attachments',
    },
    {
      card: SHARE_ALIKE_DRAFT_CARD,
      draft: 'with a share-alike snapshot scene',
    },
  ])('draws a draft $draft without accessibility violations', ({ card }) => {
    return Effect.gen(function* () {
      const container = yield* renderedCard(
        Option.some(
          WidgetCard.DraftCard({
            card,
          }),
        ),
      );

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { type SnapshotDetail, SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Cause, Function, Number, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { CollectionMarkSchema } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import { SnapshotLightboxPanel } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-panel.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * Props of {@link SnapshotPanelHost}: the detail the panel shows, or none while it loads, whether its load failed, and
 * the collections it lists, none unless a test names some, and whether the gallery holds the snapshot's record.
 */
const SnapshotPanelHostProps = Schema.Struct({
  collections: CollectionMarkSchema.pipe(Schema.Array, Schema.optionalKey),
  detail: Schema.Option(SnapshotDetailSchema),
  hasCard: Schema.optionalKey(Schema.Boolean),
  isFailed: Schema.Boolean,
});

/**
 * What the host hears: a press of a button of the panel, or of a collection.
 */
const SnapshotPanelHostMessage = UiSchema.TaggedEnum({
  Pressed: {},
  ToggledCollection: {
    collectionId: Schema.String,
  },
});

/**
 * The detail as its query would hold it: loaded, still loading, or failed.
 */
const detailResult = (detail: Option.Option<SnapshotDetail>, isFailed: boolean) => {
  return Option.match(detail, {
    onNone: () => {
      if (isFailed) {
        return NotFoundError.make({
          message: 'Photograph not found',
        }).pipe(Cause.fail, (cause) => {
          return AsyncResult.failure<SnapshotDetail, CallFailure>(cause);
        });
      }

      return AsyncResult.initial();
    },
    onSome: AsyncResult.success,
  });
};

/**
 * The gallery's record of the snapshot the panel shows, when the host is told it holds it.
 */
const cardOf = (hasCard: boolean | undefined) => {
  if (hasCard !== true) {
    return Option.none();
  }

  return Option.some(commonsSnapshotTakenOn(7, '2025-03-14'));
};

/**
 * A component that draws the lightbox's details panel on its own, since the panel stands in a sheet whose content a
 * scene never draws: its detail as a query would hold it, still loading or failed.
 */
export const SnapshotPanelHost = Html.component({
  message: SnapshotPanelHostMessage,
  model: Schema.Struct({
    copies: Schema.Finite,
    toggled: Schema.String,
  }),
  name: 'SnapshotPanelHost',
  props: SnapshotPanelHostProps,
}).make({
  init: Function.constant({
    copies: 0,
    toggled: '',
  }),
  update: {
    Pressed: ($) => {
      return $.evolve({
        copies: Number.increment,
      });
    },
    ToggledCollection: ($, { collectionId }) => {
      return $.evolve({
        toggled: collectionId,
      });
    },
  },
  view: (h, model) => {
    const { detail, isFailed } = h.props;

    const panel = SnapshotLightboxPanel(h, {
      onCopy: SnapshotPanelHostMessage.Pressed(),
      onReject: SnapshotPanelHostMessage.Pressed(),
      onSaveAssessment: Function.constant(SnapshotPanelHostMessage.Pressed()),
      onToggleCollection: (collectionId) => {
        return SnapshotPanelHostMessage.ToggledCollection({
          collectionId,
        });
      },
      onToggleFavorite: SnapshotPanelHostMessage.Pressed(),
      props: {
        assessment: {
          failure: Option.none(),
          isSaving: false,
        },
        card: cardOf(h.props.hasCard),
        collections: h.props.collections ?? [],
        favorite: Option.none(),
        id: Option.some(SnapshotIdSchema.make('commons:7')),
        licenceMode: 'commercial',
        result: detailResult(detail, isFailed),
      },
    });

    return h.div.children(panel, h.p.attr('aria-label', 'Copies').children(`${model.copies}`), h.p.attr('aria-label', 'Toggled').children(model.toggled));
  },
});

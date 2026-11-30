import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { type SnapshotDetail, SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Cause, Function, Number, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { SnapshotLightboxPanel } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-panel.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * Props of {@link SnapshotPanelHost}: the detail the panel shows, or none while it loads, and whether its load failed.
 */
const SnapshotPanelHostProps = Schema.Struct({
  detail: Schema.Option(SnapshotDetailSchema),
  isFailed: Schema.Boolean,
});

/**
 * What the host hears: a press of a button of the panel.
 */
const SnapshotPanelHostMessage = UiSchema.TaggedEnum({
  Pressed: {},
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
 * A component that draws the lightbox's details panel on its own, since the panel stands in a sheet whose content a
 * scene never draws: its detail as a query would hold it, still loading or failed.
 */
export const SnapshotPanelHost = Html.component({
  message: SnapshotPanelHostMessage,
  model: Schema.Struct({
    copies: Schema.Finite,
  }),
  name: 'SnapshotPanelHost',
  props: SnapshotPanelHostProps,
}).make({
  init: Function.constant({
    copies: 0,
  }),
  update: {
    Pressed: ($) => {
      return $.evolve({
        copies: Number.increment,
      });
    },
  },
  view: (h, model) => {
    const { detail, isFailed } = h.props;

    const panel = SnapshotLightboxPanel(h, {
      onCopy: SnapshotPanelHostMessage.Pressed(),
      onReject: SnapshotPanelHostMessage.Pressed(),
      onSaveAssessment: Function.constant(SnapshotPanelHostMessage.Pressed()),
      onToggleFavorite: SnapshotPanelHostMessage.Pressed(),
      props: {
        assessment: {
          failure: Option.none(),
          isSaving: false,
        },
        card: Option.none(),
        favorite: Option.none(),
        id: Option.some(SnapshotIdSchema.make('commons:7')),
        licenceMode: 'commercial',
        result: detailResult(detail, isFailed),
      },
    });

    return h.div.children(panel, h.p.attr('aria-label', 'Copies').children(`${model.copies}`));
  },
});

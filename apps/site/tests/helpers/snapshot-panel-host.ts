import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { type SnapshotDetail, SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { Cause, Function, Option, Schema } from 'effect';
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
 * A component that draws the lightbox's details panel on its own, since the panel stands in a sheet whose content a
 * scene never draws: its detail as a query would hold it, still loading or failed.
 */
export const SnapshotPanelHost = Html.component({
  message: UiSchema.TaggedEnum({
    Pressed: {},
  }),
  model: Schema.Struct({}),
  name: 'SnapshotPanelHost',
  props: SnapshotPanelHostProps,
}).make({
  init: Function.constant({}),
  update: {
    Pressed: ($) => {
      return $.model;
    },
  },
  view: (h) => {
    const { detail, isFailed } = h.props;

    return SnapshotLightboxPanel(h, {
      props: {
        card: Option.none(),
        licenceMode: 'commercial',
        result: Option.match(detail, {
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
        }),
      },
    });
  },
});

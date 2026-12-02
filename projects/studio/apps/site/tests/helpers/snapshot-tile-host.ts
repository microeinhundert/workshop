import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { SnapshotSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Function, Schema } from 'effect';

import { SnapshotTile } from '#src/features/snapshots/ui/snapshot-tile/snapshot-tile.ts';

/**
 * Props of {@link SnapshotTileHost}: the snapshot its tile shows.
 */
const SnapshotTileHostProps = Schema.Struct({
  snapshot: SnapshotSchema,
});

/**
 * What the host hears: a press or a key on its tile.
 */
const SnapshotTileHostMessage = UiSchema.TaggedEnum({
  Pressed: {},
});

/**
 * A component that draws a snapshot's tile on its own, which is a view function and so has no scene of its own.
 */
export const SnapshotTileHost = Html.component({
  message: SnapshotTileHostMessage,
  model: Schema.Struct({}),
  name: 'SnapshotTileHost',
  props: SnapshotTileHostProps,
}).make({
  init: Function.constant({}),
  update: {
    Pressed: ($) => {
      return $;
    },
  },
  view: (h) => {
    return SnapshotTile(h, {
      onFavorite: SnapshotTileHostMessage.Pressed(),
      onOpen: SnapshotTileHostMessage.Pressed(),
      onReject: SnapshotTileHostMessage.Pressed(),
      props: {
        isFavorite: false,
        snapshot: h.props.snapshot,
      },
    });
  },
});

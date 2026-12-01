import type { Html } from '@effect/ui/html';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { PanZoom } from '@studio/ui/shared/ui/pan-zoom/pan-zoom.ts';
import { PreviewImage } from '@studio/ui/shared/ui/preview-image/preview-image.ts';
import { Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { type LightboxPicture, lightboxPicture } from '#src/features/snapshots/model/snapshot-lightbox-picture.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Props of {@link SnapshotLightboxStage}: the gallery's own record of the snapshot shown, if it holds it, whether the
 * details sheet is docked beside it, and the snapshot's detail as its query holds it.
 */
export interface SnapshotLightboxStageProps {
  readonly card: Option.Option<Snapshot>;
  readonly isDocked: boolean;
  readonly result: AsyncResult.AsyncResult<SnapshotDetail, CallFailure>;
}

/**
 * Options of {@link SnapshotLightboxStage}: its `props`.
 */
export interface SnapshotLightboxStageOptions {
  readonly props: SnapshotLightboxStageProps;
}

/**
 * Options of {@link SnapshotLightboxStagePicture}: the picture, as its `props`.
 */
interface SnapshotLightboxStagePictureOptions {
  readonly props: LightboxPicture;
}

/**
 * The picture in the frame that pans and zooms it in place, fitted to the window.
 */
const SnapshotLightboxStagePicture = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxStagePictureOptions) => {
  const { alt, src } = options.props;

  return PanZoom(h, {
    props: {
      isShown: true,
      label: 'Zoom',
    },
    view: PreviewImage(h, {
      key: `snapshot-lightbox-${src}`,
      props: {
        alt,
        class: styles.picture,
        fallback: 'labelled',
        sizes: '100vw',
        src,
        srcset: '',
      },
    }),
  });
};

/**
 * The key of the zoom frame: the snapshot it shows, so moving to another snapshot starts its zoom afresh while the
 * larger preview replacing the card's keeps it.
 */
const zoomKeyOf = (card: Option.Option<Snapshot>) => {
  return Option.match(card, {
    onNone: Function.constant('snapshot-zoom'),
    onSome: (snapshot) => {
      return `snapshot-zoom-${snapshot.id}`;
    },
  });
};

/**
 * The photograph fitted to the window, which a person pans and zooms in place (the gestures and keys of `PanZoom`),
 * over the lightbox's dark ground.
 */
export const SnapshotLightboxStage = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxStageOptions) => {
  const picture = Option.match(
    lightboxPicture({
      card: options.props.card,
      detail: AsyncResult.value(options.props.result),
    }),
    {
      onNone: Function.constant([]),
      onSome: (shown) => {
        return [
          SnapshotLightboxStagePicture(h, {
            props: shown,
          }).key(zoomKeyOf(options.props.card)),
        ];
      },
    },
  );

  return h.div.class(styles.stage, options.props.isDocked && styles.docked).children(...picture);
};

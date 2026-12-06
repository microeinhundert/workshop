import type { Html } from '@effect/ui/html';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { AmbientBackdrop } from '@microeinhundert/studio-ui/shared/ui/ambient-backdrop/ambient-backdrop.ts';
import { PanZoom } from '@microeinhundert/studio-ui/shared/ui/pan-zoom/pan-zoom.ts';
import { PreviewImage } from '@microeinhundert/studio-ui/shared/ui/preview-image/preview-image.ts';
import { ViewerPosition } from '@microeinhundert/studio-ui/shared/ui/viewer-position/viewer-position.ts';
import { ViewerTitle } from '@microeinhundert/studio-ui/shared/ui/viewer-title/viewer-title.ts';
import { Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { type LightboxPicture, lightboxPicture } from '#src/features/snapshots/model/snapshot-lightbox-picture.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Props of {@link SnapshotLightboxStage}: the gallery's own record of the snapshot shown, if it holds it, where it sits
 * among the gallery's snapshots, as the counter reads it, and the snapshot's detail as its query holds it.
 */
export interface SnapshotLightboxStageProps {
  readonly card: Option.Option<Snapshot>;
  readonly position: Option.Option<string>;
  readonly result: AsyncResult.AsyncResult<SnapshotDetail, CallFailure>;
}

/**
 * Options of {@link SnapshotLightboxStage}.
 */
export interface SnapshotLightboxStageOptions {
  /**
   * The props of {@link SnapshotLightboxStage}.
   */
  readonly props: SnapshotLightboxStageProps;
}

/**
 * Options of {@link SnapshotLightboxStagePicture}.
 */
interface SnapshotLightboxStagePictureOptions {
  /**
   * The picture.
   */
  readonly props: LightboxPicture;
}

/**
 * Options of {@link SnapshotLightboxStageShown}.
 */
interface SnapshotLightboxStageShownOptions {
  /**
   * The gallery's record of the snapshot, the picture it shows and its position among the gallery's.
   */
  readonly props: {
    readonly card: Option.Option<Snapshot>;
    readonly picture: LightboxPicture;
    readonly position: Option.Option<string>;
  };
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
 * What fills the stage of a photograph: its blurred, darkened copy over the whole screen, the photograph itself zoomed
 * and panned in place over it, and its title at the top.
 */
const SnapshotLightboxStageShown = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxStageShownOptions) => {
  const { card, picture, position } = options.props;

  return [
    AmbientBackdrop(h, {
      props: {
        sizes: '100vw',
        src: picture.src,
        srcset: '',
      },
    }),
    SnapshotLightboxStagePicture(h, {
      props: picture,
    }).key(zoomKeyOf(card)),
    ViewerTitle(h, {
      view: [h.strong.children(picture.alt)],
    }),
    ...Option.match(position, {
      onNone: Function.constant([]),
      onSome: (words) => {
        return [
          ViewerPosition(h, {
            props: words,
          }),
        ];
      },
    }),
  ];
};

/**
 * The photograph filling the screen edge to edge, fitted to the window and panned and zoomed in place (the gestures and
 * keys of `PanZoom`), over a blurred, darkened copy of itself, under its title; the details sheet lies over it.
 */
export const SnapshotLightboxStage = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxStageOptions) => {
  const shown = Option.match(
    lightboxPicture({
      card: options.props.card,
      detail: AsyncResult.value(options.props.result),
    }),
    {
      onNone: Function.constant([]),
      onSome: (picture) => {
        return SnapshotLightboxStageShown(h, {
          props: {
            card: options.props.card,
            picture,
            position: options.props.position,
          },
        });
      },
    },
  );

  return h.div.class(styles.stage).children(...shown);
};

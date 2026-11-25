import { StarIcon } from '@studio/icons/star.tsx';
import { ThinkingAura } from '@studio/ui/components/thinking-aura/thinking-aura.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { type ComponentProgram, onEvent, preventDefault } from '@studio/ui/lib/component-programs.ts';
import { reflow, riseIn, shrinkOut } from '@studio/ui/lib/motion.ts';
import { isPlainClick } from '@studio/ui/lib/plain-click.ts';
import { Effect, Function, Match, Option } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import { isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { imageState, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import type { PreviewPriority } from '#src/shared/model/preview-priority.ts';
import { IMAGE_TILE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/image-tile/image-tile.module.css';

/**
 * Props of {@link ImageTile}: the image it shows, what pressing it does and how soon its picture is wanted.
 */
interface ImageTileProps {
  readonly image: ViewerImage;
  readonly onOpen: ComponentProgram;
  readonly priority: PreviewPriority;
}

/**
 * What fills a tile whose image is not ready: that it is generating, centered over a thinking aura, or that it did
 * not finish, centered on a dim red ground.
 */
const ImageTileState = (
  handle: Handle<{
    readonly image: ViewerImage;
  }>,
) => {
  return () => {
    return Match.value(imageState(handle.props.image)).pipe(
      Match.when('ready', Function.constNull),
      Match.when('generating', () => {
        return (
          <span class={styles.state}>
            <ThinkingAura />
            <span class={styles.stateText}>Generating</span>
          </span>
        );
      }),
      Match.when('failed', () => {
        return (
          <span class={classNames(styles.state, styles.failed)}>
            <span class={styles.stateText}>Didn't finish</span>
          </span>
        );
      }),
      Match.exhaustive,
    );
  };
};

/**
 * Props of {@link ImageTileTarget}: the tile's content and label, its image's own page if it has one, the state of
 * its image, and the behaviour that opens the viewer.
 */
interface ImageTileTargetProps {
  readonly children: RemixNode;
  readonly href: Option.Option<string>;
  readonly label: string;
  readonly onOpen: ComponentProgram;
  readonly state: string;
}

/**
 * What a tile is pressed through: a link to its image's own page, which the viewer opens over in place once the page
 * runs, or a button where the image has no page. A click on the link with a modifier key or another button opens it as
 * the browser does, in a new tab or window; the button, which has nothing for the browser to open, opens the viewer on
 * any click.
 */
const ImageTileTarget = (handle: Handle<ImageTileTargetProps>) => {
  const open = onEvent(handle, 'click', (event) => {
    if (Option.isSome(handle.props.href) && !isPlainClick(event)) {
      return Effect.void;
    }

    return Effect.andThen(preventDefault(event), handle.props.onOpen);
  });

  return () => {
    const { children, href, label, state } = handle.props;

    return Option.match(href, {
      onNone: () => {
        return (
          <button aria-label={label} class={styles.tile} data-state={state} mix={[open, reflow(), riseIn(), shrinkOut()]} type="button">
            {children}
          </button>
        );
      },
      onSome: (url) => {
        return (
          <a aria-label={label} class={styles.tile} data-state={state} href={url} mix={[open, reflow(), riseIn(), shrinkOut()]}>
            {children}
          </a>
        );
      },
    });
  };
};

/**
 * One square tile of an image grid: the image cropped to fill it, a star on favorites, and its state centered over a
 * thinking aura or a dim red ground while it is not ready. Pressing it opens the viewer at this image.
 */
export const ImageTile = (handle: Handle<ImageTileProps>) => {
  return () => {
    const { image, onOpen, priority } = handle.props;

    return (
      <ImageTileTarget href={image.viewUrl} label={`Open ${image.label}`} onOpen={onOpen} state={imageState(image)}>
        {Option.match(image.imageUrl, {
          onNone: Function.constNull,
          onSome: (url) => {
            return <PreviewImage alt="" class={styles.picture} fallback="labelled" priority={priority} sizes={IMAGE_TILE_SIZES} src={url} view="tile" />;
          },
        })}
        <ImageTileState image={image} />
        {isFavorite(image.favorite) && (
          <span class={styles.star}>
            <StarIcon />
          </span>
        )}
      </ImageTileTarget>
    );
  };
};

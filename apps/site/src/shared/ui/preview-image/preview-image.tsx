import { ImageOffIcon } from '@studio/icons/image-off.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { useLoadFailure } from '@studio/ui/lib/load-failure.ts';
import { fadeIn } from '@studio/ui/lib/motion.ts';
import type { Record } from 'effect';
import type { Handle } from 'remix/component';

import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import type { PreviewPriority } from '#src/shared/model/preview-priority.ts';

import styles from '#src/shared/ui/preview-image/preview-image.module.css';

/**
 * What a preview shows in place of its image once it could not be loaded: a crossed-out picture over "Preview
 * unavailable" for an image a person looks at, the picture alone for a small decorative image beside its own label,
 * or nothing for a blurred backdrop.
 */
type PreviewFallback = 'blank' | 'icon' | 'labelled';

/**
 * The attributes that tell the browser when to fetch an image.
 */
interface LoadingAttributes {
  readonly fetchpriority: 'auto' | 'high';
  readonly loading: 'eager' | 'lazy';
}

/**
 * The loading attributes of each priority: the main picture is fetched first, a visible one at once, a deferred one as
 * it comes near the screen.
 */
const LOADING: Record.ReadonlyRecord<PreviewPriority, LoadingAttributes> = {
  deferred: {
    fetchpriority: 'auto',
    loading: 'lazy',
  },
  main: {
    fetchpriority: 'high',
    loading: 'eager',
  },
  visible: {
    fetchpriority: 'auto',
    loading: 'eager',
  },
};

/**
 * Props of {@link PreviewImage}: the preview's address and text, the widths it is drawn at, the rendering it is
 * picked from (`tile` for tiles, covers and thumbnails, `detail` for the viewer), its class, what it shows once it
 * could not be loaded, the class that places that fallback when it should not simply fill the image's frame, and how
 * soon it is wanted: deferred, loading as it comes near the screen, unless named otherwise.
 */
interface PreviewImageProps {
  readonly alt: string;
  readonly class: string;
  readonly fallback: PreviewFallback;
  readonly fallbackClass?: string;
  readonly priority?: PreviewPriority;
  readonly sizes: string;
  readonly src: string;
  readonly view: 'detail' | 'tile';
}

/**
 * The fallback of a preview that could not be loaded: a crossed-out picture on a dim red ground, over "Preview
 * unavailable" when labelled. The picture alone is decorative, since an image drawn that small sits beside its label.
 */
export const PreviewImageFallback = (
  handle: Handle<{
    readonly class: string | undefined;
    readonly labelled: boolean;
  }>,
) => {
  return () => {
    const { labelled } = handle.props;

    return (
      <span aria-hidden={labelled ? undefined : 'true'} class={classNames(styles.unavailable, handle.props.class)} data-fallback={labelled ? 'labelled' : 'icon'} mix={fadeIn()}>
        <ImageOffIcon />
        {labelled && <span class={styles.label}>Preview unavailable</span>}
      </span>
    );
  };
};

/**
 * A preview image picked from the renderings of its view. A preview that fails to load is tried again after a growing
 * pause, while nothing is drawn, and once the retries are spent shows its fallback: a crossed-out picture with or
 * without "Preview unavailable", or nothing, as its props ask.
 */
export const PreviewImage = (handle: Handle<PreviewImageProps>) => {
  const { failed, markFailed, retrying } = useLoadFailure(handle);

  return () => {
    const { props } = handle;

    if (failed() && props.fallback !== 'blank') {
      return <PreviewImageFallback class={props.fallbackClass} labelled={props.fallback === 'labelled'} />;
    }

    if (failed() || retrying()) {
      return null;
    }

    const { fetchpriority, loading } = LOADING[props.priority ?? 'deferred'];

    return <img alt={props.alt} class={props.class} decoding="async" draggable={false} fetchpriority={fetchpriority} loading={loading} mix={[markFailed, fadeIn()]} sizes={props.sizes} src={props.src} srcset={previewSourceSet(props.src, props.view)} />;
  };
};

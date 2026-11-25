import { MutableRef, Number, Option, type Types } from 'effect';
import { createMixin } from 'remix/component';

/**
 * Arguments of {@link snapTo}: the position of the child to bring into view. Remix demands a mutable argument tuple.
 */
type SnapToArguments = Types.Mutable<readonly [index: number]>;

/**
 * The part of a scroll-snap strip that tells which child is in view: how far it is scrolled and how wide one child is.
 */
type Strip = Pick<HTMLElement, 'clientWidth' | 'scrollLeft'>;

/**
 * The child of a horizontal scroll-snap strip that is in view, one host width per child: the one nearest to where
 * the strip is scrolled, so a swipe past the middle of a child already names the next one. A strip not laid out yet,
 * with no width, shows none.
 */
export const visibleSlide = (strip: Strip): Option.Option<number> => {
  if (strip.clientWidth <= 0) {
    return Option.none();
  }

  return Option.some(Number.round(strip.scrollLeft / strip.clientWidth, 0));
};

/**
 * Mixin that scrolls its horizontal scroll-snap host to the child at `index`, one host width per child, after each
 * commit that names a new index. The host keeps whatever position the user swipes to until the index changes, and an
 * index naming the child already in view, as when the user swiped to it, scrolls nothing.
 */
export const snapTo = createMixin<HTMLElement, SnapToArguments>(
  (handle) => {
    const shown = MutableRef.make(Option.none<number>());

    return (index) => {
      handle.queueTask((host) => {
        const isShown = Option.exists(MutableRef.get(shown), (current) => {
          return current === index;
        });

        MutableRef.set(shown, Option.some(index));

        if (isShown || Option.contains(visibleSlide(host), index)) {
          return;
        }

        host.scrollTo({
          behavior: 'instant',
          left: index * host.clientWidth,
        });
      });

      return handle.element;
    };
  },
  {
    ssr: false,
  },
);

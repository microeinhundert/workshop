import { MutableRef, Option, type Types } from 'effect';
import { createMixin } from 'remix/component';

/**
 * Arguments of {@link snapTo}: the position of the child to bring into view. Remix demands a mutable argument tuple.
 */
type SnapToArguments = Types.Mutable<readonly [index: number]>;

/**
 * Mixin that scrolls its horizontal scroll-snap host to the child at `index`, one host width per child, after each
 * commit that names a new index. The host keeps whatever position the user swipes to until the index changes.
 */
export const snapTo = createMixin<HTMLElement, SnapToArguments>(
  (handle) => {
    const shown = MutableRef.make(Option.none<number>());

    return (index) => {
      handle.queueTask((host) => {
        const isShown = Option.exists(MutableRef.get(shown), (current) => {
          return current === index;
        });

        if (isShown) {
          return;
        }

        MutableRef.set(shown, Option.some(index));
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

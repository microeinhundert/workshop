import { MutableRef, Number, Option } from 'effect';
import { createMixin, on } from 'remix/component';

import { closeDisclosure } from '#src/lib/closing-motion.tsx';

/**
 * How far a sheet is dragged down before letting go closes it, in pixels.
 */
const CLOSING_DISTANCE = 96;

/**
 * Where a drag started on the handle, while one runs.
 */
type DragStart = MutableRef.MutableRef<Option.Option<number>>;

/**
 * The sheet a handle drags: the element the handle sits in.
 */
const sheetOf = (handle: HTMLElement) => {
  return handle.parentElement ?? handle;
};

/**
 * Draws a sheet dragged down by a distance, as the custom property its stylesheet moves it by, and marks it with
 * `data-dragging` while the drag runs, so the stylesheet can follow the finger without a transition.
 */
const drawDrag = (handle: HTMLElement, distance: number) => {
  const sheet = sheetOf(handle);
  sheet.style.setProperty('--sheet-drag', `${distance}px`);
  sheet.toggleAttribute('data-dragging', distance > 0);
};

/**
 * How far below where the drag started the pointer is; a drag upwards counts as none.
 */
const dragged = (start: DragStart, event: PointerEvent) => {
  return Option.match(MutableRef.get(start), {
    onNone: () => {
      return 0;
    },
    onSome: (from) => {
      return Number.max(0, event.clientY - from);
    },
  });
};

/**
 * The listeners that drag a sheet by its handle: pressing starts the drag and captures the pointer, moving draws the
 * sheet dragged, and letting go past the closing distance closes the disclosure with its closing motion, which runs
 * on from where the sheet was let go; the sheet returns to its place when the drag ends short or is cancelled.
 */
const dragListeners = (start: DragStart) => {
  /**
   * Ends a drag, closing the disclosure when the sheet was dragged far enough.
   */
  const finish = (host: HTMLElement, isClosing: boolean) => {
    MutableRef.set(start, Option.none());
    drawDrag(host, 0);
    const details = host.closest('details');

    if (isClosing && details !== null) {
      closeDisclosure(details);
    }
  };

  return [
    on<HTMLElement, 'pointerdown'>('pointerdown', (event) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      MutableRef.set(start, Option.some(event.clientY));
    }),
    on<HTMLElement, 'pointermove'>('pointermove', (event) => {
      if (Option.isSome(MutableRef.get(start))) {
        drawDrag(event.currentTarget, dragged(start, event));
      }
    }),
    on<HTMLElement, 'pointerup'>('pointerup', (event) => {
      finish(event.currentTarget, dragged(start, event) > CLOSING_DISTANCE);
    }),
    on<HTMLElement, 'pointercancel'>('pointercancel', (event) => {
      finish(event.currentTarget, false);
    }),
  ];
};

/**
 * Mixin for the grab handle of a sheet inside a `<details>` disclosure: dragging the handle down moves the sheet
 * with the pointer, and letting go past a short distance closes the disclosure the sheet belongs to; letting go
 * sooner springs the sheet back. The sheet's stylesheet moves it by `--sheet-drag` and follows the pointer without
 * a transition under `[data-dragging]`; the handle's sets `touch-action: none`, so the page does not scroll instead.
 */
export const dragToClose = createMixin<HTMLElement>(
  (handle) => {
    const listeners = dragListeners(MutableRef.make(Option.none<number>()));

    return () => {
      return <handle.element mix={listeners} />;
    };
  },
  {
    ssr: false,
  },
);

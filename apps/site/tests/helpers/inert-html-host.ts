import { Html } from '@effect/ui/html';
import { Function, Layer } from 'effect';

/**
 * A rectangle of no size, which an inert host answers a measurement with.
 */
const NO_RECT = {
  bottom: 0,
  height: 0,
  left: 0,
  right: 0,
  top: 0,
  width: 0,
  x: 0,
  y: 0,
};

/**
 * The element operations of the HTML host for a play on `TestHost`, which has no elements to focus, scroll or measure:
 * each does nothing, so a Command that uses one runs and a play reads it in the message log.
 */
export const INERT_HTML_HOST = Layer.succeed(
  Html.Host,
  Html.Host.of({
    blur: Function.constVoid,
    focus: Function.constVoid,
    measure: Function.constant(NO_RECT),
    requestSubmit: Function.constFalse,
    scrollIntoView: Function.constVoid,
    select: Function.constVoid,
    showPicker: Function.constFalse,
  }),
);

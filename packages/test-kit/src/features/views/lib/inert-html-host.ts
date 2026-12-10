import { Html } from '@effect/ui/html';
import { Function, Layer } from 'effect';

/**
 * The box `measure` reports for every element: none.
 */
const NO_BOX: Html.Rect = {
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
 * An `Html.Host` whose element operations do nothing: a Command that focuses, blurs, scrolls, measures, selects,
 * submits or shows a picker through a ref finds the service instead of crashing a test with "Service not found:
 * @effect/ui/html/Html/Host", and reports no box and no submitted form or opened picker. `TestHost` provides no
 * `Html.Host` of its own; a test that checks where focus went provides its own `Layer.succeed(Html.Host, …)` that
 * records the calls.
 */
export const inertHtmlHost = Layer.succeed(
  Html.Host,
  Html.Host.of({
    blur: Function.constVoid,
    focus: Function.constVoid,
    measure: Function.constant(NO_BOX),
    requestSubmit: Function.constFalse,
    scrollIntoView: Function.constVoid,
    select: Function.constVoid,
    showPicker: Function.constFalse,
  }),
);

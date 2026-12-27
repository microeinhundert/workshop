import { Dialog } from '@effect/ui-kit';
import { type Effect, Schema } from 'effect';

/**
 * The Model of an open dialog of Effect UI kit once its first open frame has rendered, so it no longer holds the dialog
 * at its starting style, decoded with the kit's own Model schema: what a Scene passes `givenChild` for a view drawn on
 * the kit's `Dialog`, such as a modal, an alert or a sheet (`scene.givenChild(Dialog, started)` after
 * `const started = yield* startedDialog`). A Scene never runs a mount and `TestHost` never commits a frame, so the
 * kit's own dialog stays `starting` there. The kit's public types leave its Model untyped and `givenChild` takes any
 * value, so the decode is what checks this one: a change of the kit's Model fails the Scene that uses it.
 */
export const startedDialog: Effect.Effect<unknown, Schema.SchemaError> = Schema.decodeEffect(Dialog.model)({
  closeMethod: null,
  mounted: true,
  nestedOpen: 0,
  openMethod: 'mouse',
  reason: null,
  started: true,
  trigger: null,
});

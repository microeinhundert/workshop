import { Schema } from 'effect';

/**
 * The failure the program of `json-printer-run.ts`'s `failure` case ends with.
 */
export class ValueUnread extends Schema.TaggedError<
  ValueUnread,
  {
    readonly brand: unique symbol;
  }
>()('ValueUnread', {
  message: Schema.String,
}) {}

/**
 * The failure the layer of `json-printer-run.ts`'s `layer-failure` case ends with.
 */
export class LayerUnbuilt extends Schema.TaggedError<
  LayerUnbuilt,
  {
    readonly brand: unique symbol;
  }
>()('LayerUnbuilt', {
  message: Schema.String,
}) {}

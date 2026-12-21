import { Schema } from 'effect';

/**
 * A preview opens only HTTPS images and product pages.
 */
const Link = Schema.optionalKey(Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/]+/u)));

/**
 * The same contract drives MCP validation and the embedded view.
 */
export const Sheet = Schema.Struct({
  actions: Schema.Array(Schema.String),
  caption: Schema.String,
  items: Schema.Array(
    Schema.Struct({
      action: Schema.String,
      detail: Schema.optionalKey(Schema.String),
      image: Link,
      link: Link,
      name: Schema.String,
    }),
  ),
  title: Schema.NonEmptyString,
});

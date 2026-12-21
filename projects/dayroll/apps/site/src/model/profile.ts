import { Option, Schema } from 'effect';

const Reference = Schema.Struct({ assetId: Schema.String, role: Schema.String, notes: Schema.String });
const Garment = Schema.Struct({
  name: Schema.String,
  collection: Schema.Literals(['owned', 'saved', 'worn']),
  assetId: Schema.optionalKey(Schema.String),
  url: Schema.optionalKey(Schema.String),
  priceEUR: Schema.optionalKey(Schema.Finite),
  size: Schema.optionalKey(Schema.String),
  availability: Schema.optionalKey(Schema.String),
  look: Schema.optionalKey(Schema.String),
});
const Shoot = Schema.Struct({
  id: Schema.String,
  brief: Schema.String,
  locks: Schema.Array(Schema.String),
  runs: Schema.Array(Schema.String),
  references: Schema.Array(Reference),
  garments: Schema.Array(Garment),
  review: Schema.String,
});
const Profile = Schema.Struct({
  name: Schema.String,
  appearance: Schema.String,
  hair: Schema.String,
  style: Schema.String,
  sizes: Schema.String,
  credits: Schema.Finite,
  references: Schema.Array(Reference),
  wardrobe: Schema.Array(Garment),
  shoots: Schema.Array(Shoot),
});
const decode = Schema.decodeUnknownOption(Profile, { onExcessProperty: 'error' });

/** Refuse incomplete replacements and preserve the distinction between no allowance and a paid run. */
export function parseProfile(value: unknown) {
  return Option.getOrUndefined(decode(value));
}

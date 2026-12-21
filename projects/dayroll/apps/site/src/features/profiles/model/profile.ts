import { Schema } from 'effect';

/**
 * A durable FLUX Library identifier.
 */
const AssetIdSchema = Schema.NonEmptyString.pipe(Schema.brand('AssetId'));

/**
 * A FLUX Library file assigned to a specific aspect of a shoot.
 */
const Reference = Schema.Struct({
  assetId: AssetIdSchema,
  notes: Schema.String,
  role: Schema.String,
});

/**
 * Negative prices and credit amounts cannot enter a saved profile.
 */
export const Amount = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

/**
 * One garment can belong to a saved look and have a separate worn entry.
 */
const Garment = Schema.Struct({
  assetId: Schema.optionalKey(AssetIdSchema),
  availability: Schema.optionalKey(Schema.String),
  collection: Schema.Literals(['owned', 'saved', 'worn']),
  look: Schema.optionalKey(Schema.String),
  name: Schema.String,
  priceEUR: Schema.optionalKey(Amount),
  size: Schema.optionalKey(Schema.String),
  url: Schema.optionalKey(Schema.String),
});

/**
 * References and decisions needed to resume without repeating an uncertain submission.
 */
const Shoot = Schema.Struct({
  brief: Schema.String,
  garments: Schema.Array(Garment),
  id: Schema.NonEmptyString.pipe(Schema.brand('ShootId')),
  locks: Schema.Array(Schema.String),
  references: Schema.Array(Reference),
  review: Schema.String,
  runs: Schema.Array(Schema.String),
});

/**
 * The current appearance and collection for one person.
 */
export const Profile = Schema.Struct({
  appearance: Schema.String,
  credits: Amount,
  hair: Schema.String,
  name: Schema.String.check(Schema.isPattern(/\S/u)),
  references: Schema.Array(Reference),
  shoots: Schema.Array(Shoot),
  sizes: Schema.String,
  style: Schema.String,
  wardrobe: Schema.Array(Garment),
});

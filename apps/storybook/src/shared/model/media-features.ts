import { pipe, Schema, String } from 'effect';

/**
 * The media features a story can be seen under, as its globals name
 * them; `system` leaves a feature as the reader's machine has it.
 */
const MediaFeaturesSchema = Schema.Struct({
  colorScheme: Schema.Literals(['system', 'dark']),
  contrast: Schema.Literals(['system', 'more']),
  forcedColors: Schema.Literals(['system', 'active']),
  motion: Schema.Literals(['system', 'reduce']),
});

/**
 * The media features of one story.
 */
export type MediaFeatures = typeof MediaFeaturesSchema.Type;

/**
 * The media features the globals of a story name; a value no feature has fails.
 */
export const decodeFeatures = Schema.decodeUnknownEffect(MediaFeaturesSchema);

/**
 * The media features the globals of a story name, where they name them well.
 */
export const featuresOf = Schema.decodeUnknownOption(MediaFeaturesSchema);

/**
 * Every feature as the reader's machine has it.
 */
export const SYSTEM_FEATURES: MediaFeatures = {
  colorScheme: 'system',
  contrast: 'system',
  forcedColors: 'system',
  motion: 'system',
};

/**
 * A media condition that always holds.
 */
const ALWAYS = '(min-width: 0px)';

/**
 * A media condition that never holds.
 */
const NEVER = '(max-width: 0px)';

/**
 * How a stylesheet asks for a feature, and how for its absence.
 */
interface FeatureQueries {
  readonly absent: RegExp;
  readonly present: RegExp;
}

/**
 * How a stylesheet asks about higher contrast.
 */
const CONTRAST_QUERIES: FeatureQueries = {
  absent: /\(prefers-contrast:\s*(?:less|no-preference)\)/gu,
  present: /\(prefers-contrast:\s*more\)/gu,
};

/**
 * How a stylesheet asks about reduced motion.
 */
const MOTION_QUERIES: FeatureQueries = {
  absent: /\(prefers-reduced-motion:\s*no-preference\)/gu,
  present: /\(prefers-reduced-motion(?::\s*reduce)?\)/gu,
};

/**
 * The condition as it reads where the feature is present, if it is to be.
 */
const withFeature = (condition: string, isPresent: boolean, { absent, present }: FeatureQueries): string => {
  if (!isPresent) {
    return condition;
  }

  return pipe(condition, String.replaceAll(present, ALWAYS), String.replaceAll(absent, NEVER));
};

/**
 * A stylesheet's media condition as it reads where the features hold: what asks for a feature
 * the story is seen under always holds, and what asks for its absence never does. Forced
 * colours are left alone, since a stylesheet's rules are only half of them: the browser's own
 * palette is the other. The colour scheme is too, since `light-dark()` asks no media condition.
 */
export const emulatedCondition = (condition: string, { contrast, motion }: MediaFeatures): string => {
  return withFeature(withFeature(condition, contrast === 'more', CONTRAST_QUERIES), motion === 'reduce', MOTION_QUERIES);
};

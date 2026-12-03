import { Duration, Option, Schema } from 'effect';

/**
 * The rule a new issue's title must keep: a title that starts with an emoji (a first word without a letter or a digit)
 * may have at most `emojiPrefixMaxWords` words after it. A title without one is not counted.
 */
export const TitleRuleSchema = Schema.Struct({
  emojiPrefixMaxWords: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
    description: 'How many words may follow a first word that has no letter or digit (an emoji) in a new issue title.',
    examples: [8],
  }),
});

/**
 * The rule a new issue's title must keep.
 */
export type TitleRule = typeof TitleRuleSchema.Type;

/**
 * What `harness-kit tracker` reads from the configuration beside the tracker itself:
 *
 * - `titleRule`: the rule `create` enforces on a title before it asks the tracker anything; none when absent.
 * - `dedupeWindowMinutes`: how far back `create` looks for an issue with the same title before it creates one, and
 *   after a create whose outcome it cannot tell; 60 when absent.
 */
export const TrackerSettingsSchema = Schema.Struct({
  dedupeWindowMinutes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({
      description: 'How many minutes back `create` looks for an issue with the same title before it creates one, and after a create whose outcome it cannot tell; 60 when absent.',
      examples: [30],
    })
    .pipe(Schema.optionalKey),
  titleRule: TitleRuleSchema.annotate({
    description: 'The rule `create` enforces on a new issue title before it asks the tracker anything: a title that starts with an emoji may have at most `emojiPrefixMaxWords` words after it. None when absent.',
  }).pipe(Schema.optionalKey),
});

/**
 * What `harness-kit tracker` reads from the configuration beside the tracker itself.
 */
export type TrackerSettings = typeof TrackerSettingsSchema.Type;

/**
 * How far back `create` looks for an issue with the same title when the configuration does not say.
 */
const DEFAULT_DEDUPE_WINDOW = Duration.hours(1);

/**
 * How far back `create` looks for an issue with the same title, in whole minutes, as `find_recent` takes it.
 */
export const dedupeWindowMinutes = (settings: TrackerSettings) => {
  return Option.getOrElse(Option.fromUndefinedOr(settings.dedupeWindowMinutes), () => {
    return Duration.toMinutes(DEFAULT_DEDUPE_WINDOW);
  });
};

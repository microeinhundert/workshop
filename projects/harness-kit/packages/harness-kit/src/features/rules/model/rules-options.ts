// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, type Duration, Function, Match, Option, Order, pipe, Schema, String } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';
import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';

/**
 * Where a rules source applies: `always`, in a repository of any stack (`stack`), or in a repository of a project of
 * any group (`group`). The sources are copied in that order, so a group variant replaces the stack rule of the same
 * name.
 */
export const RuleScopeSchema = Schema.Literals(['always', 'stack', 'group']);

/**
 * Where a rules source applies.
 */
export type RuleScope = typeof RuleScopeSchema.Type;

/**
 * A folder of rules: every `*.md` file directly in `from` (absolute, or relative to the folder of the configuration the
 * hook loaded) is copied into `into` below the target (default: the target itself). Both may name `{stack}` and
 * `{group}`, filled in with the repository's stack and its project's group; a source that names one the repository
 * does not have is skipped.
 */
export const RuleSourceSchema = Schema.Struct({
  from: Schema.NonEmptyString.annotate({
    description: 'The folder of `*.md` rules to copy, absolute or relative to the folder of the configuration the hook loaded; it may name `{stack}` and `{group}`.',
    examples: ['rules/{stack}'],
  }),
  into: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The folder below the target the rules are copied into; the target itself when absent. It may name `{stack}` and `{group}`.',
      examples: ['{stack}'],
    }),
  ),
  scope: RuleScopeSchema.annotate({
    description: 'Where the source applies: `always`, in a repository of any stack (`stack`), or in a repository of a project of any group (`group`).',
  }),
});

/**
 * A folder of rules.
 */
export type RuleSource = typeof RuleSourceSchema.Type;

/**
 * The folder Claude Code reads rules from, below which every target must lie: the first sync of an older kit's target
 * empties it, so it may never name a folder of the project's own.
 */
const RULES_FOLDER = '.claude/rules/';

/**
 * The segments a target may not hold: an empty one (a doubled or trailing `/`), `.` and `..`.
 */
const UNPLAIN_SEGMENTS = ['', '.', '..'];

/**
 * Whether a target lies below `.claude/rules/`, not at it.
 */
const isBelowRulesFolder = (target: string): boolean => {
  return pipe(target, String.startsWith(RULES_FOLDER)) && String.length(target) > String.length(RULES_FOLDER);
};

/**
 * A target folder: relative to the session's folder, below `.claude/rules/`, with no `.` or `..` segment.
 */
const TargetSchema = Schema.NonEmptyString.check(
  Schema.makeFilter(
    (target) => {
      const plain = Array.every(String.split(target, '/'), (segment) => {
        return !Array.contains(UNPLAIN_SEGMENTS, segment);
      });

      if (plain && isBelowRulesFolder(target)) {
        return true;
      }

      return `is not a folder below ${RULES_FOLDER} (no . or .. segment, no trailing /): ${target}`;
    },
    {
      toJsonSchema: unexpressedCheck,
    },
  ),
);

/**
 * What the sync does when git does not ignore the target: add it to the repository's `info/exclude` (and warn when that
 * does not help), warn, or nothing.
 */
export const IgnoreModeSchema = Schema.Literals(['info-exclude', 'warn', 'none']);

/**
 * What the sync does when git does not ignore the target.
 */
export type IgnoreMode = typeof IgnoreModeSchema.Type;

/**
 * The options of the rules Policy, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const RulesOptionsSchema = Schema.Struct({
  announceBudget: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How many bytes of rule text `announceChanged` adds to the session at most; past it, the remaining file names are listed (8192 when absent).',
    }),
  ),
  announceChanged: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether the text of each new or changed rule, not an unchanged one, is added to the session context, so a session that started before a rule changed works from the new text; `false` when absent.',
    }),
  ),
  deadlineMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long the sync may take, in milliseconds, before it says why it could not finish (6000 when absent).',
    }),
  ),
  ignore: Schema.optionalKey(
    IgnoreModeSchema.annotate({
      description: "What it does when git does not ignore the target: `info-exclude` adds it to the repository's `info/exclude` and warns only if git still does not ignore it, `warn` only warns, `none` does neither; `info-exclude` when absent.",
    }),
  ),
  sources: Schema.Array(RuleSourceSchema).annotate({
    description: 'The folders to copy `*.md` rules from, each `{ from, scope, into? }`, `scope` being `always`, `stack` (`{stack}` in the path) or `group` (`{group}`).',
  }),
  target: Schema.optionalKey(
    TargetSchema.annotate({
      description: "The folder below `.claude/rules/`, relative to the session's folder, that the sync writes its rules into at each start, removing only the files it wrote before; `.claude/rules/harness` when absent.",
      examples: ['.claude/rules/harness'],
    }),
  ),
});

/**
 * The options of the rules Policy.
 */
export type RulesOptions = typeof RulesOptionsSchema.Type;

/**
 * The rules options with their defaults filled in, the sources in the order they are copied.
 */
export interface RulesSettings {
  readonly announceBudget: number;
  readonly announceChanged: boolean;
  readonly deadline: Duration.Duration;
  readonly ignore: IgnoreMode;
  readonly sources: readonly RuleSource[];
  readonly target: string;
}

/**
 * The target when the options name none.
 */
const DEFAULT_TARGET = '.claude/rules/harness';

/**
 * The bytes of rule text announced at most when the options name no budget: 8 KiB.
 */
const DEFAULT_ANNOUNCE_BUDGET = 8192;

/**
 * The rank of a scope in the copy order.
 */
const scopeRank = (scope: RuleScope): number => {
  return Match.value(scope).pipe(Match.when('always', Function.constant(0)), Match.when('stack', Function.constant(1)), Match.when('group', Function.constant(2)), Match.exhaustive);
};

/**
 * Orders sources by scope, keeping the written order within one.
 */
const BY_SCOPE: Order.Order<RuleSource> = Order.mapInput(Order.Number, (source: RuleSource) => {
  return scopeRank(source.scope);
});

/**
 * The settings for the given options, defaults filled in.
 */
export const rulesSettings = (options: RulesOptions): RulesSettings => {
  return {
    announceBudget: options.announceBudget ?? DEFAULT_ANNOUNCE_BUDGET,
    announceChanged: options.announceChanged ?? false,
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    ignore: options.ignore ?? 'info-exclude',
    sources: Array.sort(options.sources, BY_SCOPE),
    target: options.target ?? DEFAULT_TARGET,
  };
};

/**
 * What a repository has that sources are scoped by: its stack and its project's group, each when known.
 */
export interface RepositoryTraits {
  readonly group: Option.Option<string>;
  readonly stack: Option.Option<string>;
}

/**
 * A value that may fill a placeholder: one plain path segment.
 */
const SEGMENT = /^[\w-]+$/u;

/**
 * The traits a source may name as a placeholder, `{stack}` and `{group}`.
 */
const TRAIT_NAMES: readonly (keyof RepositoryTraits)[] = ['stack', 'group'];

/**
 * The placeholder that names a trait.
 */
const placeholderOf = (name: keyof RepositoryTraits): string => {
  return `{${name}}`;
};

/**
 * Fills one trait's placeholder into a text: the text as it is when it does not name the trait; none when it does
 * and the repository does not have the trait or its value is no plain segment.
 */
const fillTrait = (traits: RepositoryTraits) => {
  return (text: Option.Option<string>, name: keyof RepositoryTraits): Option.Option<string> => {
    return Option.flatMap(text, (current) => {
      if (!pipe(current, String.includes(placeholderOf(name)))) {
        return Option.some(current);
      }

      return Option.map(Option.filter(traits[name], String.isNonEmpty), (value) => {
        return pipe(current, String.replaceAll(placeholderOf(name), value));
      });
    });
  };
};

/**
 * The text with its placeholders filled in from the repository's traits; none when it names one the repository does not
 * have, or whose value is no plain segment.
 */
const filled = (text: string, traits: RepositoryTraits): Option.Option<string> => {
  const plainTraits: RepositoryTraits = {
    group: Option.filter(traits.group, (value) => {
      return SEGMENT.test(value);
    }),
    stack: Option.filter(traits.stack, (value) => {
      return SEGMENT.test(value);
    }),
  };

  return Array.reduce(TRAIT_NAMES, Option.some(text), fillTrait(plainTraits));
};

/**
 * Whether a source's folder names a placeholder.
 */
const isTemplated = (from: string): boolean => {
  return Array.some(TRAIT_NAMES, (name) => {
    return pipe(from, String.includes(placeholderOf(name)));
  });
};

/**
 * A source as it applies to a repository: the folder its rules are copied from and the folder below the target they
 * are copied into, and whether it names a placeholder, so its folder is expected to be missing for some repositories.
 */
export interface AppliedSource {
  readonly from: string;
  readonly into: string;
  readonly templated: boolean;
}

/**
 * Whether the repository has what a scope needs.
 */
const inScope = (scope: RuleScope, traits: RepositoryTraits): boolean => {
  return Match.value(scope).pipe(
    Match.when('always', Function.constTrue),
    Match.when('stack', () => {
      return Option.isSome(traits.stack);
    }),
    Match.when('group', () => {
      return Option.isSome(traits.group);
    }),
    Match.exhaustive,
  );
};

/**
 * The sources that apply to a repository with the given traits, in their copy order, placeholders filled in.
 */
export const appliedSources = (sources: readonly RuleSource[], traits: RepositoryTraits): readonly AppliedSource[] => {
  return Array.getSomes(
    Array.map(sources, (source) => {
      return pipe(
        Option.liftPredicate(source, (candidate) => {
          return inScope(candidate.scope, traits);
        }),
        Option.flatMap((candidate) => {
          return Option.all({
            from: filled(candidate.from, traits),
            into: filled(candidate.into ?? '', traits),
          });
        }),
        Option.map(({ from, into }): AppliedSource => {
          return {
            from,
            into,
            templated: isTemplated(source.from),
          };
        }),
      );
    }),
  );
};

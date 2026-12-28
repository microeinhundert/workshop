import { Array, Effect, Option, Path, pipe, Result } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { ProjectUnresolved } from '#src/features/project/model/project-failures.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { legacyExcludeLines } from '#src/features/rules/api/legacy-exclude.ts';
import { type RefilledTarget, refillTarget, type RuleFile, ruleFilesIn, skipReason } from '#src/features/rules/api/rule-files.ts';
import { type AppliedSource, appliedSources, type RepositoryTraits, type RulesOptions, type RulesSettings, rulesSettings } from '#src/features/rules/model/rules-options.ts';
import { checkWithin, sessionCheckoutRoot, sessionStartDecision } from '#src/features/session/lib/session-start-check.ts';
import { DryRun, reportedDrift } from '#src/shared/lib/dry-run.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * What the sync knows of the repository: its traits, and the problem that left them unknown, if any.
 */
interface KnownTraits {
  readonly problems: readonly string[];
  readonly traits: RepositoryTraits;
}

/**
 * The traits of a repository whose project cannot be resolved: none, with the reason.
 */
const unresolvedTraits = (root: string) => {
  return (failure: ProjectUnresolved) => {
    return Effect.succeed<KnownTraits>({
      problems: [`The stack and group rules were not written, since the project of ${shownName(root)} cannot be resolved: ${failure.message} ${failure.fix}`],
      traits: {
        group: Option.none(),
        stack: Option.none(),
      },
    });
  };
};

/**
 * The stack and group of the repository the session works in: a listed project's own, an unlisted repository's
 * detected stack and no group, and neither, with the reason, when its project cannot be resolved.
 */
const repositoryTraits = Effect.fnUntraced(function* (cwd: string) {
  const projectResolver = yield* ProjectResolver;
  const root = yield* projectResolver.repositoryRoot(Option.some(cwd));

  return yield* projectResolver.resolve(root).pipe(
    Effect.map((project): KnownTraits => {
      return {
        problems: [],
        traits: {
          group: Option.some(project.group),
          stack: project.stack,
        },
      };
    }),
    Effect.catchTags({
      NotListed: (unlisted) => {
        return Effect.succeed<KnownTraits>({
          problems: [],
          traits: {
            group: Option.none(),
            stack: unlisted.detectedStack,
          },
        });
      },
      ProjectCatalogInvalid: unresolvedTraits(root),
      ProjectSourceFailed: unresolvedTraits(root),
    }),
  );
});

/**
 * The folder relative source folders start from: that of the configuration file that names the entry, else the
 * repository root.
 */
const sourceBase = (cwd: string, configFolder: Option.Option<string>) => {
  return Option.match(configFolder, {
    onNone: () => {
      return ProjectResolver.use((projectResolver) => {
        return projectResolver.repositoryRoot(Option.some(cwd));
      });
    },
    onSome: Effect.succeed,
  });
};

/**
 * What one source gives: its rule files, and the problems it met.
 */
interface SourceFiles {
  readonly files: readonly RuleFile[];
  readonly problems: readonly string[];
}

/**
 * The rule files one source gives, and the problem when a folder it names without a placeholder is missing.
 */
const sourceFiles = Effect.fnUntraced(function* (base: string, source: AppliedSource) {
  const path = yield* Path.Path;
  const from = path.resolve(base, source.from);
  const names = yield* ruleFilesIn(from);

  if (Option.isNone(names)) {
    const found: SourceFiles = {
      files: [],
      problems: source.templated ? [] : [`The rules folder ${from} does not exist, so its rules were not written.`],
    };

    return found;
  }

  const found: SourceFiles = {
    files: Array.map(names.value, (name): RuleFile => {
      return {
        destination: path.join(source.into, name),
        source: path.join(from, name),
      };
    }),
    problems: [],
  };

  return found;
});

/**
 * Whether two rule files are written to the same place.
 */
const isSameDestination = (first: RuleFile, second: RuleFile): boolean => {
  return first.destination === second.destination;
};

/**
 * The rule files of every source, later ones replacing earlier ones of the same destination, so a group variant
 * replaces the stack rule of its name.
 */
const lastByDestination = (found: readonly SourceFiles[]): readonly RuleFile[] => {
  return pipe(
    found,
    Array.flatMap(({ files }) => {
      return files;
    }),
    Array.reverse,
    Array.dedupeWith(isSameDestination),
    Array.reverse,
  );
};

/**
 * The rule files of every source that applies to the repository the session works in, with the problems met.
 */
const applicableFiles = Effect.fnUntraced(function* (cwd: string, settings: RulesSettings, configFolder: Option.Option<string>) {
  const known = yield* repositoryTraits(cwd);
  const base = yield* sourceBase(cwd, configFolder);

  const found = yield* Effect.forEach(
    appliedSources(settings.sources, known.traits),
    (source) => {
      return sourceFiles(base, source);
    },
    {
      concurrency: 1,
    },
  );

  return {
    files: lastByDestination(found),
    problems: [
      ...known.problems,
      ...Array.flatMap(found, ({ problems }) => {
        return problems;
      }),
    ],
  };
});

/**
 * The line a list of rule names gives, with the names joined; none for no names.
 */
const namedLine = (names: readonly string[], line: (joined: string) => string): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(names)) {
    return [];
  }

  return [line(Array.join(Array.map(names, shownName), ', '))];
};

/**
 * The line that a target is out of date, naming each way it is; none when it is in date.
 */
const outOfDateLine = (target: string, stale: readonly string[]): readonly string[] => {
  return Array.match(stale, {
    onEmpty: Array.empty<string>,
    onNonEmpty: (parts) => {
      return [`${target} is out of date: ${Array.join(parts, '; ')}.`];
    },
  });
};

/**
 * The lines that name what a refill changed in a target: the rules a sync wrote and removed, or under a dry run
 * (`DryRun`, which `settings check` runs) one line that the target is out of date, naming both, reported as drift
 * (`reportedDrift`); none when nothing changed.
 */
const refillLines = Effect.fnUntraced(function* (target: string, refilled: RefilledTarget) {
  const dryRun = yield* DryRun;

  const changed = Array.map(refilled.changed, (rule) => {
    return rule.destination;
  });

  if (!dryRun) {
    return [
      ...namedLine(changed, (names) => {
        return `Wrote the new or changed rules ${names} into ${target}.`;
      }),
      ...namedLine(refilled.removed, (names) => {
        return `Removed the rules ${names} from ${target}, which are no longer in their sources.`;
      }),
    ];
  }

  const stale = [
    ...namedLine(changed, (names) => {
      return `the rules ${names} are new or changed`;
    }),
    ...namedLine(refilled.removed, (names) => {
      return `the rules ${names} are no longer in their sources`;
    }),
  ];

  return yield* reportedDrift(outOfDateLine(target, stale));
});

/**
 * What a rules sync in the call's folder reports: why it wrote nothing, the problems it met, and the rules it wrote,
 * new or changed; nothing when every rule was already in place. Under a dry run (`DryRun`) it writes no rule
 * (`refillTarget`) and names the rules it would write or remove.
 */
const rulesContexts = Effect.fn('rulesContexts')(function* (input: HookInput, settings: RulesSettings, entry: ConstructedEntry) {
  const path = yield* Path.Path;
  const root = input.cwd;
  const skip = yield* skipReason(root);

  if (Option.isSome(skip)) {
    return [`${skip.value}, so no rules were written.`];
  }

  const { files, problems } = yield* applicableFiles(input.cwd, settings, entry.configFolder);
  const refilled = yield* refillTarget(path.join(root, settings.target), files, entry.id);
  const lines = yield* refillLines(settings.target, refilled);
  const unexcluded = yield* legacyExcludeLines(root, settings.target);

  return [...problems, ...lines, ...unexcluded];
});

/**
 * The context when the sync could not finish, with the reason.
 */
const unsyncedRules = (root: string, reason: string): string => {
  return `The rules of ${shownName(root)} were not synced: ${reason}.`;
};

/**
 * The rules Policy's rule for the given options: run by `harness-kit settings sync` as at a session start in the
 * project's root, refills the target with the rules that apply, removing only the files it wrote before. A sync that
 * cannot finish (a file it cannot write, a crash, or its deadline) says why, which `settings check` reports as drift
 * (`reportedDrift`), since the target went unchecked.
 */
export const rulesRule = (options: RulesOptions, entry: ConstructedEntry): RuleRun => {
  const settings = rulesSettings(options);

  return Effect.fn('rulesRule')(function* (input: HookInput) {
    const root = yield* sessionCheckoutRoot(input);
    const checked = yield* checkWithin(rulesContexts(input, settings, entry), settings.deadline);

    if (Result.isSuccess(checked)) {
      return sessionStartDecision(checked.success);
    }

    const unsynced = yield* reportedDrift([unsyncedRules(root, checked.failure)]);

    return sessionStartDecision(unsynced);
  });
};

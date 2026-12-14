import { Array, Effect, Option, Path, pipe } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { sessionFolder } from '#src/features/project/api/repository-root.ts';
import type { ProjectUnresolved } from '#src/features/project/model/project-failures.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { type ChangedRule, refillTarget, type RuleFile, ruleFilesIn, skipReason } from '#src/features/rules/api/rule-files.ts';
import { targetIgnoreWarning } from '#src/features/rules/api/target-ignore.ts';
import { type AppliedSource, appliedSources, type RepositoryTraits, type RulesOptions, type RulesSettings, rulesSettings } from '#src/features/rules/model/rules-options.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { unlessDryRun } from '#src/shared/lib/dry-run.ts';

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
      problems: [`The stack and group rules were not written, since the project of ${root} cannot be resolved: ${failure.message} ${failure.fix}`],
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
const sameDestination = (first: RuleFile, second: RuleFile): boolean => {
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
    Array.dedupeWith(sameDestination),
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
 * The size of a text in bytes, as UTF-8.
 */
const byteSize = (text: string): number => {
  return new TextEncoder().encode(text).length;
};

/**
 * The rules that fit the budget, in order, and the rest: the first rule that would pass the budget and every one after
 * it are left out.
 */
const withinBudget = (changed: readonly ChangedRule[], budget: number) => {
  const fitting = pipe(
    changed,
    Array.map((rule) => {
      return byteSize(rule.text);
    }),
    Array.scan(0, (used, size) => {
      return used + size;
    }),
    Array.drop(1),
    Array.takeWhile((used) => {
      return used <= budget;
    }),
  );

  return Array.splitAt(changed, fitting.length);
};

/**
 * The context that announces the new or changed rules: the text of each up to the budget, then the names of the rest;
 * none when no rule is new or changed or announcing is off.
 */
const announcement = (settings: RulesSettings, changed: readonly ChangedRule[]): Option.Option<string> => {
  if (!settings.announceChanged || Array.isReadonlyArrayEmpty(changed)) {
    return Option.none();
  }

  const [shown, left] = withinBudget(changed, settings.announceBudget);

  const texts = Array.map(shown, (rule) => {
    return `${settings.target}/${rule.destination}:\n\n${rule.text}`;
  });

  const names = Array.join(
    Array.map(left, (rule) => {
      return rule.destination;
    }),
    ', ',
  );

  const omitted = Array.isReadonlyArrayNonEmpty(left) ? [`Not shown, past the budget of ${settings.announceBudget} bytes: ${names}. Read them in ${settings.target}.`] : [];

  return Option.some(Array.join(['These rules are new or changed since the last sync; follow their new text.', ...texts, ...omitted], '\n\n'));
};

/**
 * The contexts of a rules sync in the session's folder: why it wrote nothing, the problems it met, the new or changed
 * rules when announced, and the warning when git does not ignore its target; none when it wrote every rule quietly.
 * Under a dry run (`DryRun`) it writes no rule (`refillTarget`), and neither asks git whether the target is ignored nor
 * adds it to the exclude file, so it warns of nothing there.
 */
const rulesContexts = Effect.fn('rulesContexts')(function* (input: HookInput, settings: RulesSettings, entry: ConstructedEntry) {
  const path = yield* Path.Path;
  const folder = yield* sessionFolder(Option.some(input.cwd));
  const skip = yield* skipReason(folder);

  if (Option.isSome(skip)) {
    return [`${skip.value}, so no rules were written.`];
  }

  const { files, problems } = yield* applicableFiles(input.cwd, settings, entry.configFolder);
  const changed = yield* refillTarget(path.join(folder, settings.target), files, entry.id);
  const warning = yield* unlessDryRun(targetIgnoreWarning(folder, settings.target, settings.ignore), Option.none());

  return [...problems, ...Option.toArray(announcement(settings, changed)), ...Option.toArray(warning)];
});

/**
 * The context when the sync could not finish, with the reason.
 */
const unsyncedRules = (root: string, reason: string): string => {
  return `The rules of ${root} were not synced: ${reason}. They may be missing or stale for this session.`;
};

/**
 * The rules Policy's rule for the given options: at a session start, refills the target with the rules that apply,
 * removing only the files it wrote before.
 */
export const rulesRule = (options: RulesOptions, entry: ConstructedEntry): RuleRun => {
  const settings = rulesSettings(options);

  return (input: HookInput) => {
    return sessionStartRule(
      {
        check: () => {
          return rulesContexts(input, settings, entry);
        },
        unchecked: unsyncedRules,
      },
      settings.deadline,
    )(input);
  };
};

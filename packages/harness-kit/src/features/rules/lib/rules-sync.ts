import { Array, Effect, Option, Path, pipe } from 'effect';

import { ConfigChain } from '#src/features/config/model/config-chain.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { sessionFolder } from '#src/features/project/api/repository-root.ts';
import type { ProjectUnresolved } from '#src/features/project/model/project-failures.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { refillTarget, type RuleFile, ruleFilesIn, skipReason } from '#src/features/rules/api/rule-files.ts';
import { targetIgnoreWarning } from '#src/features/rules/api/target-ignore.ts';
import { type AppliedSource, appliedSources, type RepositoryTraits, type RulesOptions, RulesOptionsSchema, type RulesSettings, rulesSettings } from '#src/features/rules/model/rules-options.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';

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
 * The folder relative source folders start from: that of the configuration the hook loaded, else the repository root.
 */
const sourceBase = Effect.fnUntraced(function* (cwd: string) {
  const path = yield* Path.Path;
  const configChain = yield* ConfigChain;
  const projectResolver = yield* ProjectResolver;

  return yield* Option.match(Array.head(configChain.files), {
    onNone: () => {
      return projectResolver.repositoryRoot(Option.some(cwd));
    },
    onSome: (file) => {
      return Effect.succeed(path.dirname(file));
    },
  });
});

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
const applicableFiles = Effect.fnUntraced(function* (cwd: string, settings: RulesSettings) {
  const known = yield* repositoryTraits(cwd);
  const base = yield* sourceBase(cwd);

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
 * The contexts of a rules sync in the session's folder: why it wrote nothing, the problems it met and the warning when
 * git does not ignore its target; none when it wrote every rule quietly.
 */
export const rulesContexts = Effect.fn('rulesContexts')(function* (input: HookInput, settings: RulesSettings) {
  const path = yield* Path.Path;
  const folder = yield* sessionFolder(Option.some(input.cwd));
  const skip = yield* skipReason(folder);

  if (Option.isSome(skip)) {
    return [`${skip.value}, so no rules were written.`];
  }

  const { files, problems } = yield* applicableFiles(input.cwd, settings);
  yield* refillTarget(path.join(folder, settings.target), files);
  const warning = yield* targetIgnoreWarning(folder, settings.target, settings.ignore);

  return [...problems, ...Option.toArray(warning)];
});

/**
 * The context when the sync could not finish, with the reason.
 */
const unsyncedRules = (root: string, reason: string): string => {
  return `The rules of ${root} were not synced: ${reason}. They may be missing or stale for this session.`;
};

/**
 * The rules Policy's rule for the given options: at a session start, refills the target with the rules that apply.
 */
const rulesRule = (options: RulesOptions): PolicyRule => {
  const settings = rulesSettings(options);

  return {
    events: ['SessionStart'],
    run: (input: HookInput) => {
      return sessionStartRule(
        {
          check: () => {
            return rulesContexts(input, settings);
          },
          unchecked: unsyncedRules,
        },
        settings.deadline,
      )(input);
    },
  };
};

/**
 * The constructor `rules` (P1): `{ "use": "rules", "id": "rules", "options": { "sources": [{ "from": "rules", "scope":
 * "always" }, { "from": "rules/stacks/{stack}", "into": "{stack}", "scope": "stack" }, { "from":
 * "rules/groups/{group}", "into": "{stack}", "scope": "group" }] } }` copies rule files into the session's folder
 * (`CLAUDE_PROJECT_DIR`, else the payload's `cwd`) at each session start: it empties its own target
 * (`.claude/rules/harness` by default, always below `.claude/rules/`) and writes the rules of every source that applies
 * to the repository's stack and its project's group, a group variant replacing the stack rule of the same name, so a
 * rule of a stack the repository no longer has is gone. It writes nothing into the home folder or the Claude Code
 * configuration folder, and keeps the target out of git through the repository's `info/exclude`, or warns. It fails
 * open, and no change of its options loosens a guardrail, since it guards nothing.
 */
export const RULES_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  make: rulesRule,
  name: PolicyConstructorNameSchema.make('rules'),
  options: RulesOptionsSchema,
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(rulesSettings(options).deadline);
  },
});

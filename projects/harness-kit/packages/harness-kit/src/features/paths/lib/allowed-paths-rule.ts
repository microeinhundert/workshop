import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Match, Option, Path, pipe, Predicate, Schema } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { declaredPath } from '#src/features/config/lib/declared-path.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import { physicalPath } from '#src/features/paths/api/physical-path.ts';
import type { AllowedPathsOptions } from '#src/features/paths/lib/allowed-paths-constructor.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { AllowedPathsListInvalid } from '#src/features/paths/model/path-failures.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, editedTarget, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';
import { listLines } from '#src/shared/model/list-lines.ts';

/**
 * Decodes the lines of a file of globs.
 */
const decodeGlobs = Schema.decodeUnknownEffect(Schema.Array(GlobSchema));

/**
 * A change a call would make, as the Policy judges it: how it is made, and the path it names from the call's folder.
 */
interface Change {
  readonly file: string;
  readonly form: string;
}

/**
 * The changes a call would make: an editing tool's file as written, so `..` and links resolve as the file system
 * resolves them, and the files a Bash command writes.
 */
const callChanges = Effect.fnUntraced(function* (call: ToolCall) {
  const edited = editedTarget(call);

  if (Option.isSome(edited)) {
    const edits: readonly Change[] = [
      {
        file: edited.value,
        form: `the ${call.toolName} tool`,
      },
    ];

    return edits;
  }

  const found = yield* callWrites(call);

  return Array.map(found.writes, (write: FileWrite): Change => {
    return {
      file: write.path,
      form: write.form,
    };
  });
});

/**
 * A path where the Policy judges it: resolved physically, or as written, from the given folder.
 */
const judgedPath = Effect.fnUntraced(function* (options: AllowedPathsOptions, cwd: string, file: string) {
  const path = yield* Path.Path;

  if (options.resolveSymlinks) {
    return yield* physicalPath(cwd, file);
  }

  return path.resolve(cwd, file);
});

/**
 * The step that clears a refused change: the configured hint, else the kit's.
 */
const refusalFix = (options: AllowedPathsOptions) => {
  return Option.getOrElse(Option.fromUndefinedOr(options.hint), Function.constant('Change only files the allowed paths match; a change anywhere else is a task for the person running the session.'));
};

/**
 * Where a change lands as the Policy judges it: the folder the Policy works in, the file, and the file relative to the
 * folder (none outside it).
 */
interface JudgedChange {
  readonly file: string;
  readonly folder: string;
  readonly relative: Option.Option<string>;
}

/**
 * The refusal of a change outside the folder the Policy works in, if `outsideRoot` refuses one.
 */
const outsideRefusal = (options: AllowedPathsOptions, change: Change, judged: JudgedChange) => {
  return Match.value(options.outsideRoot).pipe(
    Match.when('allow', () => {
      return Option.none();
    }),
    Match.when('deny', () => {
      return Option.some(
        DecisionSchema.cases.Deny.make({
          ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
          fix: refusalFix(options),
          reason: `${change.form} would write ${judged.file}, outside ${judged.folder}, where this configuration allows no change.`,
        }),
      );
    }),
    Match.exhaustive,
  );
};

/**
 * The globs a change inside the folder is matched with: those the options write, or the lines of their file, read for
 * the call and each checked to be a glob; a file that cannot be read or holds another line fails the Policy, which its
 * fail mode answers.
 */
const allowedGlobs = Effect.fnUntraced(function* (options: AllowedPathsOptions, configFolder: Option.Option<string>) {
  const { allowOnly } = options;

  if (!Predicate.hasProperty(allowOnly, 'file')) {
    return allowOnly;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const { root } = yield* PolicyRoot;

  const file = yield* declaredPath(allowOnly.file, {
    configFolder,
    fallback: root,
  });

  const text = yield* fileSystem.readFileString(file);

  return yield* decodeGlobs(listLines(text)).pipe(
    Effect.mapError((error) => {
      return AllowedPathsListInvalid.make({
        file,
        message: `The allowed paths ${file} hold a line that is not a glob: ${error.message}`,
      });
    }),
  );
});

/**
 * Where a change lands inside the folder: the configuration's folder its allowed globs are read relative to, the
 * Policy's folder and the change's path in it.
 */
interface InsidePlace {
  readonly configFolder: Option.Option<string>;
  readonly folder: string;
  readonly inside: string;
}

/**
 * The refusal of a change inside the folder the Policy works in, if no allowed glob matches it.
 */
const insideRefusal = Effect.fnUntraced(function* (options: AllowedPathsOptions, change: Change, place: InsidePlace) {
  const globs = yield* allowedGlobs(options, place.configFolder);

  if (matchesAnyGlob(globs)(place.inside)) {
    return Option.none();
  }

  return Option.some(
    DecisionSchema.cases.Deny.make({
      ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
      fix: refusalFix(options),
      reason: `${change.form} would write ${place.inside}, outside the paths this configuration allows in ${place.folder} (${Array.join(globs, ', ')}).`,
    }),
  );
});

/**
 * Where a change of a call lands, judged physically or as written.
 */
const judgeChange = Effect.fnUntraced(function* (options: AllowedPathsOptions, call: ToolCall, change: Change) {
  const { root } = yield* PolicyRoot;
  const folder = yield* judgedPath(options, '/', root);
  const file = yield* judgedPath(options, call.cwd, change.file);
  const relative = yield* rootRelative(folder, file);

  const judged: JudgedChange = {
    file,
    folder,
    relative,
  };

  return judged;
});

/**
 * A change to judge: the call that makes it, the change, and the folder of the configuration file that names the entry.
 */
interface ChangeSubject {
  readonly call: ToolCall;
  readonly change: Change;
  readonly configFolder: Option.Option<string>;
}

/**
 * The refusal of a change, if the options refuse it: one inside the folder that no allowed glob matches, or one outside
 * it when `outsideRoot` is `deny`.
 */
const changeRefusal = Effect.fnUntraced(function* (options: AllowedPathsOptions, subject: ChangeSubject) {
  const { call, change, configFolder } = subject;
  const judged = yield* judgeChange(options, call, change);

  return yield* Option.match(judged.relative, {
    onNone: () => {
      return Effect.succeed(outsideRefusal(options, change, judged));
    },
    onSome: (inside) => {
      return insideRefusal(options, change, {
        configFolder,
        folder: judged.folder,
        inside,
      });
    },
  });
});

/**
 * The Decision of `allowed-paths` for a call: a deny for its first change the options refuse.
 */
const allowedPathsDecision = (options: AllowedPathsOptions, configFolder: Option.Option<string>) => {
  return Effect.fnUntraced(function* (call: ToolCall) {
    const changes = yield* callChanges(call);

    const refusals = yield* Effect.forEach(
      changes,
      (change) => {
        return changeRefusal(options, {
          call,
          change,
          configFolder,
        });
      },
      {
        concurrency: 1,
      },
    );

    return pipe(
      Array.head(Array.getSomes(refusals)),
      Option.getOrElse(() => {
        return DecisionSchema.cases.Allow.make({});
      }),
    );
  });
};

/**
 * The rule of `allowed-paths` (`allowed-paths-constructor.ts`): it decides the `PreToolUse` calls its constructor's
 * matchers name.
 */
export const allowedPathsRule = (options: AllowedPathsOptions, { configFolder }: ConstructedEntry): RuleRun => {
  return toolCallRule(allowedPathsDecision(options, configFolder));
};

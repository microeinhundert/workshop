import { Array, Effect, Function, Match, Option, Path, pipe, Predicate } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import { physicalPath } from '#src/features/paths/api/physical-path.ts';
import type { AllowedPathsOptions } from '#src/features/paths/lib/allowed-paths-constructor.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, editedTarget, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { matchesAnyGlob } from '#src/shared/model/glob-match.ts';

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
 * The refusal of a change inside the folder the Policy works in, if no allowed glob matches it.
 */
const insideRefusal = (options: AllowedPathsOptions, change: Change, place: { readonly folder: string; readonly inside: string }) => {
  if (matchesAnyGlob(options.allowOnly)(place.inside)) {
    return Option.none();
  }

  return Option.some(
    DecisionSchema.cases.Deny.make({
      ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
      fix: refusalFix(options),
      reason: `${change.form} would write ${place.inside}, outside the paths this configuration allows in ${place.folder} (${Array.join(options.allowOnly, ', ')}).`,
    }),
  );
};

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
 * The refusal of a change, if the options refuse it: one inside the folder that no allowed glob matches, or one outside
 * it when `outsideRoot` is `deny`.
 */
const changeRefusal = Effect.fnUntraced(function* (options: AllowedPathsOptions, call: ToolCall, change: Change) {
  const judged = yield* judgeChange(options, call, change);

  return Option.match(judged.relative, {
    onNone: () => {
      return outsideRefusal(options, change, judged);
    },
    onSome: (inside) => {
      return insideRefusal(options, change, {
        folder: judged.folder,
        inside,
      });
    },
  });
});

/**
 * The Decision of `allowed-paths` for a call: a deny for its first change the options refuse.
 */
const allowedPathsDecision = (options: AllowedPathsOptions) => {
  return Effect.fnUntraced(function* (call: ToolCall) {
    const changes = yield* callChanges(call);

    const refusals = yield* Effect.forEach(
      changes,
      (change) => {
        return changeRefusal(options, call, change);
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
 * The rule of `allowed-paths` (`allowed-paths-constructor.ts`): it decides the `PreToolUse` calls its constructor's matchers name.
 */
export const allowedPathsRule = (options: AllowedPathsOptions): RuleRun => {
  return toolCallRule(allowedPathsDecision(options));
};

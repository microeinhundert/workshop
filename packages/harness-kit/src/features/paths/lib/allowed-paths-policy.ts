import { Array, Duration, Effect, Function, Match, Option, Path, pipe, Schema } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { physicalPath } from '#src/features/paths/api/physical-path.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, editedTarget, EDITING_TOOLS, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { GlobSchema, matchesAnyGlob } from '#src/shared/model/glob-match.ts';

/**
 * The options of `allowed-paths`:
 *
 * - `allowOnly`: globs relative to the folder the Policy works in; a change inside it that none matches is refused.
 * - `outsideRoot`: what a change outside that folder gets, `allow` (the default) or `deny`.
 * - `resolveSymlinks`: whether a path is judged where the file system puts it, every symbolic link followed (the
 *   default), or as written.
 * - `hint`: the step that clears a refusal, in place of the kit's own.
 */
const AllowedPathsOptionsSchema = Schema.Struct({
  allowOnly: Schema.NonEmptyArray(GlobSchema),
  hint: Schema.optionalKey(Schema.NonEmptyString),
  outsideRoot: Schema.Literals(['allow', 'deny']).pipe(Schema.withDecodingDefaultKey(Effect.succeed<'allow'>('allow'))),
  resolveSymlinks: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
});

/**
 * The decoded options of `allowed-paths`.
 */
type AllowedPathsOptions = typeof AllowedPathsOptionsSchema.Type;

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
 * The ways local options loosen the extended configuration's: a glob the extended entry does not allow, changes
 * allowed outside the folder where it refused them, and links no longer resolved.
 */
const allowLoosenings = (central: AllowedPathsOptions, local: AllowedPathsOptions) => {
  const widened = Array.map(Array.difference(local.allowOnly, central.allowOnly), (glob) => {
    return `allows ${glob}`;
  });

  return [...widened, ...(central.outsideRoot === 'deny' && local.outsideRoot === 'allow' ? ['allows changes outside the folder it works in'] : []), ...(central.resolveSymlinks && !local.resolveSymlinks ? ['no longer resolves symbolic links'] : [])];
};

/**
 * The constructor `allowed-paths` (P7): `{ "use": "allowed-paths", "id": "…", "stack": "kustomize", "options": {
 * "allowOnly": ["apps/**", "clusters/**"] } }` refuses a change, through the editing tools or Bash, inside the folder
 * the Policy works in that none of the globs matches, judged where the file system puts it (`..` taking the physical
 * parent, every symbolic link followed, a missing tail as written) unless `resolveSymlinks` is `false`. A change outside
 * that folder is allowed unless `outsideRoot` is `deny`. It fails closed, which with a `stack` means closed in that
 * stack only: elsewhere it does not run. An extending configuration may narrow the globs but not widen them.
 */
export const ALLOWED_PATHS = policyConstructor({
  failMode: 'closed',
  loosenings: allowLoosenings,
  make: (options) => {
    return toolCallRule(['Bash', ...EDITING_TOOLS], allowedPathsDecision(options));
  },
  name: PolicyConstructorNameSchema.make('allowed-paths'),
  options: AllowedPathsOptionsSchema,
  timeout: Duration.seconds(2),
});

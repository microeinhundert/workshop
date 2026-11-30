import { Array, DateTime, Duration, Effect, FileSystem, Option, Path, pipe, Result, Schema } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { knownToGit } from '#src/features/paths/api/git-known-name.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { formatTimestamp, parseTimestamp, timestampText, withinWindow } from '#src/features/paths/model/file-timestamp.ts';
import { matchesAnyGlob } from '#src/features/paths/model/path-glob.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';

/**
 * A regular expression as a configuration writes it; one that does not compile is refused.
 */
const RegExpTextSchema = Schema.NonEmptyString.check(
  Schema.makeFilter((text) => {
    const compiled = Result.try(() => {
      return new RegExp(text, 'u');
    });

    return Result.isSuccess(compiled) || `is not a regular expression: ${text}`;
  }),
);

/**
 * The options of `new-file`:
 *
 * - `glob`: the new files it checks, relative to the folder the Policy works in (`db/migrate/*.rb`).
 * - `nameRegex`: the pattern a checked file's name carries its timestamp by, in its first capture group (`^(\d{14})_`);
 *   a name it does not match is not checked.
 * - `timestampWithinMinutes`: how far from the current UTC time the timestamp may lie, either side (15).
 * - `exemptTrackedByGit`: whether a file whose name git already knows, tracked, untracked or in the history of any
 *   branch, is exempt as moved or restored rather than new (`true`).
 * - `hint`: the step that clears a refusal, in place of the kit's own.
 */
const NewFileOptionsSchema = Schema.Struct({
  exemptTrackedByGit: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  glob: Schema.NonEmptyString,
  hint: Schema.optionalKey(Schema.NonEmptyString),
  nameRegex: RegExpTextSchema,
  timestampWithinMinutes: Schema.Int.check(Schema.isGreaterThan(0)).pipe(Schema.withDecodingDefaultKey(Effect.succeed(15))),
});

/**
 * The decoded options of `new-file`.
 */
type NewFileOptions = typeof NewFileOptionsSchema.Type;

/**
 * Whether a write creates a file the glob matches: a write, not a removal, of a file inside the folder the Policy works
 * in that does not exist yet.
 */
const createsCheckedFile = Effect.fnUntraced(function* (options: NewFileOptions, write: FileWrite) {
  const fileSystem = yield* FileSystem.FileSystem;
  const { root } = yield* PolicyRoot;
  const relative = yield* rootRelative(root, write.path);

  const checked = Option.exists(relative, (inside) => {
    return matchesAnyGlob([options.glob], inside);
  });

  if (!checked || write.removal) {
    return false;
  }

  const exists = yield* fileSystem.exists(write.path);

  return !exists;
});

/**
 * The timestamp a write of a new checked file carries: none for a file that is not checked or exists already, a name
 * that carries no timestamp by the pattern, or one git knows while the exemption holds.
 */
const checkedTimestamp = Effect.fnUntraced(function* (options: NewFileOptions, write: FileWrite) {
  const path = yield* Path.Path;
  const created = yield* createsCheckedFile(options, write);
  const text = timestampText(new RegExp(options.nameRegex, 'u'), path.basename(write.path));

  if (!created || Option.isNone(text)) {
    return Option.none<string>();
  }

  if (!options.exemptTrackedByGit) {
    return text;
  }

  const known = yield* knownToGit(write.path);

  return Option.filter(text, () => {
    return !known;
  });
});

/**
 * A new checked file's timestamp as the Policy judges it: the write, the text its name carries and the current time.
 */
interface StampedWrite {
  readonly now: DateTime.Utc;
  readonly text: string;
  readonly write: FileWrite;
}

/**
 * The refusal of a new file whose timestamp is not the current UTC time, if it is not.
 */
const timestampRefusal = (options: NewFileOptions, { now, text, write }: StampedWrite) => {
  const window = Duration.minutes(options.timestampWithinMinutes);
  const current = formatTimestamp(now);

  const time = parseTimestamp(text);

  if (
    Option.exists(time, (stamp) => {
      return withinWindow(stamp, now, window);
    })
  ) {
    return Option.none();
  }

  const problem = Option.match(time, {
    onNone: () => {
      return `carries ${text}, which is no UTC time in the form %Y%m%d%H%M%S`;
    },
    onSome: () => {
      return `carries the timestamp ${text}, which is not within ${options.timestampWithinMinutes} minutes of the current UTC time, ${current}`;
    },
  });

  return Option.some(
    DecisionSchema.cases.Deny.make({
      fix: Option.getOrElse(Option.fromUndefinedOr(options.hint), () => {
        return `Name the file with the current UTC time (\`date -u +%Y%m%d%H%M%S\` prints it, ${current}) and write it again.`;
      }),
      reason: `The new file ${write.path} ${problem}.`,
    }),
  );
};

/**
 * The refusal of a write, if it creates a checked file whose timestamp is not the current UTC time.
 */
const writeRefusal = (options: NewFileOptions, now: DateTime.Utc) => {
  return (write: FileWrite) => {
    return Effect.map(
      checkedTimestamp(options, write),
      Option.flatMap((text) => {
        return timestampRefusal(options, {
          now,
          text,
          write,
        });
      }),
    );
  };
};

/**
 * The Decision of `new-file` for a call: a deny for its first new checked file whose timestamp is not now.
 */
const newFileDecision = (options: NewFileOptions) => {
  return Effect.fnUntraced(function* (call: ToolCall) {
    const found = yield* callWrites(call);
    const now = yield* DateTime.now;

    const refusals = yield* Effect.forEach(found.writes, writeRefusal(options, now), {
      concurrency: 1,
    });

    return pipe(
      refusals,
      Array.getSomes,
      Array.head,
      Option.getOrElse(() => {
        return DecisionSchema.cases.Allow.make({});
      }),
    );
  });
};

/**
 * The constructor `new-file` (P9): `{ "use": "new-file", "id": "timestamped-migration", "stack": "ruby", "options": {
 * "glob": "db/migrate/*.rb", "nameRegex": "^(\\d{14})_" } }` refuses a new file the glob matches, written with the
 * Write tool or by Bash, whose name carries a timestamp that is not the current UTC time within
 * `timestampWithinMinutes` (15), or no real time at all. A file that exists already is rewritten, not new, and a file
 * whose name git knows is moved or restored, unless `exemptTrackedByGit` is `false`. It fails open: a check that
 * cannot run never blocks a write.
 */
export const NEW_FILE = policyConstructor({
  failMode: 'open',
  make: (options) => {
    return toolCallRule(['Bash', 'Write'], newFileDecision(options));
  },
  name: PolicyConstructorNameSchema.make('new-file'),
  options: NewFileOptionsSchema,
  timeout: Duration.seconds(5),
});

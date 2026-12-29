import { Array, DateTime, Duration, Effect, FileSystem, Option, Path, pipe, Predicate } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import { knownToGit } from '#src/features/paths/api/git-known-name.ts';
import { toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { formatTimestamp, isWithinWindow, parseTimestamp, timestampText } from '#src/features/paths/model/file-timestamp.ts';
import type { NewFileOptions } from '#src/features/paths/model/new-file-options.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/file-write.ts';
import { matchesGlob } from '#src/shared/model/glob-match.ts';
import { relativeWithin } from '#src/shared/model/path-containment.ts';
import { shownName } from '#src/shared/model/printed-text.ts';
import { checkedRegExp } from '#src/shared/model/regexp-text.ts';

/**
 * Whether a write creates a file the glob matches: a write, not a removal,
 * of a file inside the folder the Policy works in that does not exist yet.
 */
const createsCheckedFile = Effect.fnUntraced(function* (options: NewFileOptions, write: FileWrite) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { root } = yield* PolicyRoot;

  const checked = Option.exists(relativeWithin(path, write.path, root), matchesGlob(options.glob));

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
  const text = timestampText(checkedRegExp(options.nameRegex), path.basename(write.path));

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
      return isWithinWindow(stamp, now, window);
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
      ...ownFixWhen(Predicate.isNotUndefined(options.hint)),
      fix: Option.getOrElse(Option.fromUndefinedOr(options.hint), () => {
        return `Name the file with the current UTC time (\`date -u +%Y%m%d%H%M%S\` prints it, ${current}) and write it again.`;
      }),
      reason: `The new file ${shownName(write.path)} ${problem}.`,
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
 * The rule of `new-file` (`new-file-constructor.ts`): it decides
 * the `PreToolUse` calls its constructor's matchers name.
 */
export const newFileRule = (options: NewFileOptions): RuleRun => {
  return toolCallRule(newFileDecision(options));
};

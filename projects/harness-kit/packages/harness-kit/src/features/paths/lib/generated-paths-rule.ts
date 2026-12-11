import { Array, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { DecisionSchema, ownFixWhen } from '#src/features/hook/model/decision.ts';
import { type GeneratedMirror, type GeneratedPathsOptions, mirrorFolder } from '#src/features/paths/lib/generated-paths-constructor.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { frontMatterField } from '#src/features/paths/model/front-matter.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { editedFile, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * Where the fix names a file's source in a mirror's hint.
 */
const SOURCE_PLACEHOLDER = '{source}';

/**
 * Whether a path relative to the Policy's folder lies inside a mirror's folder, by whole segments.
 */
const insideMirror = (mirror: GeneratedMirror, relative: string) => {
  const folder = mirrorFolder(mirror);

  return relative === folder || pipe(relative, String.startsWith(`${folder}/`));
};

/**
 * Whether a mirror's folder counts as the generated mirror: always without a stamp, else only while the stamp exists.
 */
const stamped = Effect.fnUntraced(function* (root: string, mirror: GeneratedMirror) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Option.match(Option.fromUndefinedOr(mirror.stamp), {
    onNone: () => {
      return Effect.succeed(true);
    },
    onSome: (stamp) => {
      return fileSystem.exists(path.join(root, mirrorFolder(mirror), stamp));
    },
  });
});

/**
 * The generated mirror a write lands in, if any.
 */
const mirrorOf = Effect.fnUntraced(function* (options: GeneratedPathsOptions, write: FileWrite) {
  const { root } = yield* PolicyRoot;
  const relative = yield* rootRelative(root, write.path);

  const candidates = Option.match(relative, {
    onNone: Array.empty<GeneratedMirror>,
    onSome: (inside) => {
      return Array.filter(options.mirrors, (mirror) => {
        return insideMirror(mirror, inside);
      });
    },
  });

  return yield* Effect.findFirst(candidates, (mirror) => {
    return stamped(root, mirror);
  });
});

/**
 * The source a mirrored file names in its front matter; none for a new file, an unreadable one or one without the
 * field.
 */
const fileSource = Effect.fnUntraced(function* (mirror: GeneratedMirror, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* absentWhenUnreadable(fileSystem.readFileString(file));

  return Option.flatMap(text, frontMatterField(mirror.sourceField));
});

/**
 * The refusal of a write into a generated mirror: the fix is the mirror's hint with the file's source, else a pointer
 * at the header that names it.
 */
const mirrorRefusal = Effect.fnUntraced(function* (mirror: GeneratedMirror, write: FileWrite) {
  const source = yield* fileSource(mirror, write.path);
  const folder = mirrorFolder(mirror);

  const hinted = Option.flatMap(source, (named) => {
    return Option.map(Option.fromUndefinedOr(mirror.hint), String.replaceAll(SOURCE_PLACEHOLDER, named));
  });

  return DecisionSchema.cases.Deny.make({
    ...ownFixWhen(Option.isSome(hinted)),
    fix: Option.getOrElse(hinted, () => {
      return `Edit the record at its source instead: the header of each file in ${folder}/ names it in its \`${mirror.sourceField}:\` line.`;
    }),
    reason: `${write.form} would write ${write.path}, inside the generated mirror ${folder}/, which is generated from its source and never edited by hand.`,
  });
});

/**
 * A write that lands in a generated mirror, with the mirror, if it does.
 */
const mirroredWrite = (options: GeneratedPathsOptions) => {
  return (write: FileWrite) => {
    return Effect.map(
      mirrorOf(options, write),
      Option.map((mirror) => {
        return {
          mirror,
          write,
        };
      }),
    );
  };
};

/**
 * The Decision of `generated-paths` for a call: a deny for its first write into a generated mirror.
 */
const generatedPathsDecision = (options: GeneratedPathsOptions) => {
  return Effect.fnUntraced(function* (call: ToolCall) {
    const edited = yield* editedFile(call);
    const found = Option.toArray(edited);

    const hits = yield* Effect.forEach(found, mirroredWrite(options), {
      concurrency: 1,
    });

    return yield* pipe(
      hits,
      Array.getSomes,
      Array.head,
      Option.match({
        onNone: () => {
          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        onSome: ({ mirror, write }) => {
          return mirrorRefusal(mirror, write);
        },
      }),
    );
  });
};

/**
 * The rule of `generated-paths` (`generated-paths-constructor.ts`): it decides the `PreToolUse` calls its constructor's
 * matchers name.
 */
export const generatedPathsRule = (options: GeneratedPathsOptions): RuleRun => {
  return toolCallRule(generatedPathsDecision(options));
};

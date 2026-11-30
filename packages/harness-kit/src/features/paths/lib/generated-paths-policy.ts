import { Array, Duration, Effect, FileSystem, Option, Path, pipe, Predicate, Result, Schema, String } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { rootRelative, toolCallRule } from '#src/features/paths/lib/tool-call-rule.ts';
import { frontMatterField } from '#src/features/paths/model/front-matter.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { callWrites, EDITING_TOOLS, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import type { FileWrite } from '#src/features/protection/model/protected-areas.ts';

/**
 * Where the fix names a file's source in a mirror's hint.
 */
const SOURCE_PLACEHOLDER = '{source}';

/**
 * A generated mirror:
 *
 * - `path`: its folder, relative to the folder the Policy works in.
 * - `stamp`: a file in that folder whose presence proves the folder is the generated mirror; without it, the folder
 *   always is.
 * - `sourceField`: the front matter field of a mirrored file that names its source (`source`).
 * - `hint`: the fix, with `{source}` standing for that source; used when the file names one.
 */
const GeneratedMirrorSchema = Schema.Struct({
  hint: Schema.optionalKey(Schema.NonEmptyString),
  path: Schema.NonEmptyString,
  sourceField: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('source'))),
  stamp: Schema.optionalKey(Schema.NonEmptyString),
});

/**
 * One generated mirror, decoded.
 */
type GeneratedMirror = typeof GeneratedMirrorSchema.Type;

/**
 * The options of `generated-paths`: its `mirrors`.
 */
const GeneratedPathsOptionsSchema = Schema.Struct({
  mirrors: Schema.NonEmptyArray(GeneratedMirrorSchema),
});

/**
 * The decoded options of `generated-paths`.
 */
type GeneratedPathsOptions = typeof GeneratedPathsOptionsSchema.Type;

/**
 * A mirror's folder as written, without a leading `./` or a trailing slash.
 */
const mirrorFolder = (mirror: GeneratedMirror) => {
  return pipe(mirror.path, String.replace(/^(?:\.\/)+/u, ''), String.replace(/\/+$/u, ''));
};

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

  const text = yield* fileSystem.readFileString(file).pipe(Effect.option);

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
    const found = yield* callWrites(call);

    const hits = yield* Effect.forEach(found.writes, mirroredWrite(options), {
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
 * The ways local options loosen the extended configuration's: a mirror they no longer guard, or guard only where a
 * stamp is that the extended entry does not ask for.
 */
const mirrorLoosenings = (central: GeneratedPathsOptions, local: GeneratedPathsOptions) => {
  return Array.filterMap(central.mirrors, (mirror) => {
    const kept = Array.findFirst(local.mirrors, (candidate) => {
      return mirrorFolder(candidate) === mirrorFolder(mirror);
    });

    return Option.match(kept, {
      onNone: () => {
        return Result.succeed(`no longer guards the generated mirror ${mirrorFolder(mirror)}`);
      },
      onSome: (localMirror) => {
        const { stamp } = localMirror;

        if (Predicate.isUndefined(stamp) || stamp === mirror.stamp) {
          return Result.failVoid;
        }

        return Result.succeed(`guards the generated mirror ${mirrorFolder(mirror)} only where its stamp ${stamp} is`);
      },
    });
  });
};

/**
 * The constructor `generated-paths` (P7): `{ "use": "generated-paths", "id": "…", "options": { "mirrors": [{ "path":
 * "docs/decisions", "stamp": ".pulled", "hint": "Edit the record at its source: {source}" }] } }` refuses every write
 * into a generated mirror, through the editing tools or Bash, and names the file's source from its front matter in the
 * fix. A mirror with a `stamp` is one only where that file exists. An extending configuration may add mirrors but not
 * drop one or add a stamp to one.
 */
export const GENERATED_PATHS = policyConstructor({
  failMode: 'closed',
  loosenings: mirrorLoosenings,
  make: (options) => {
    return toolCallRule(['Bash', ...EDITING_TOOLS], generatedPathsDecision(options));
  },
  name: PolicyConstructorNameSchema.make('generated-paths'),
  options: GeneratedPathsOptionsSchema,
  timeout: Duration.seconds(2),
});

// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Effect, Function, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';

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
  hint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The fix, with `{source}` standing for the file's source; used when the file names one.",
      examples: ['Edit the record at its source: {source}'],
    }),
  ),
  path: Schema.NonEmptyString.annotate({
    description: "The mirror's folder, relative to the folder the Policy works in.",
    examples: ['docs/decisions'],
  }),
  sourceField: Schema.NonEmptyString.annotate({
    description: 'The front matter field of a mirrored file that names its source.',
    examples: ['source'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('source'))),
  stamp: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "A file in the mirror's folder whose presence proves the folder is the generated mirror; without it, the folder always is.",
      examples: ['.pulled'],
    }),
  ),
});

/**
 * One generated mirror, decoded.
 */
export type GeneratedMirror = typeof GeneratedMirrorSchema.Type;

/**
 * The options of `generated-paths`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
const GeneratedPathsOptionsSchema = Schema.Struct({
  mirrors: Schema.NonEmptyArray(GeneratedMirrorSchema).annotate({
    description: 'The generated mirrors, each `{ path, stamp?, sourceField?, hint? }`: a folder whose files are written from a source, which an edit must change instead.',
  }),
});

/**
 * The decoded options of `generated-paths`.
 */
export type GeneratedPathsOptions = typeof GeneratedPathsOptionsSchema.Type;

/**
 * A mirror's folder as written, without a leading `./` or a trailing slash.
 */
export const mirrorFolder = (mirror: GeneratedMirror) => {
  return pipe(mirror.path, String.replace(/^(?:\.\/)+/u, ''), String.replace(/\/+$/u, ''));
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
export const GENERATED_PATHS = builtInConstructor({
  decide: ({ generatedPathsRule }, options) => {
    return generatedPathsRule(options);
  },
  failMode: 'closed',
  loosenings: mirrorLoosenings,
  matchers: Function.constant({
    events: ['PreToolUse'],
    tools: ['Bash', ...EDITING_TOOLS],
  }),
  name: 'generated-paths',
  options: GeneratedPathsOptionsSchema,
  rules: () => {
    return import('#src/features/paths/lib/generated-paths-rule.ts');
  },
  timeout: Duration.seconds(2),
});

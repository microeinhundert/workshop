// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Effect, Function, Option, Predicate, Schema } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';

/**
 * The options of `allowed-paths`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
const AllowedPathsOptionsSchema = Schema.Struct({
  allowOnly: Schema.Union([
    Schema.NonEmptyArray(
      GlobSchema.annotate({
        examples: ['apps/**'],
      }),
    ),
    Schema.Struct({
      file: Schema.NonEmptyString.annotate({
        description: "The path of a file of globs, one per line (`#` starts a comment), relative to the Policy's root, absolute, in the home folder (`~/`) or, from `./` or `../`, relative to the configuration file that names it.",
        examples: ['./allowed-paths.txt'],
      }),
    }),
  ]).annotate({
    description: 'Globs relative to the folder the Policy works in, written out or in a `{ file }` of globs; a change inside it that none matches is refused.',
  }),
  hint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The step that clears a refusal, in place of the kit's own.",
      examples: ['Edit only the folders under apps/ or clusters/.'],
    }),
  ),
  outsideRoot: Schema.Literals(['allow', 'deny'])
    .annotate({
      description: 'What a change outside that folder gets: `allow` or `deny`.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed<'allow'>('allow'))),
  resolveSymlinks: Schema.Boolean.annotate({
    description: 'Whether a path is judged where the file system puts it, every symbolic link followed, or as written.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
});

/**
 * The decoded options of `allowed-paths`.
 */
export type AllowedPathsOptions = typeof AllowedPathsOptionsSchema.Type;

/**
 * Tells two lists of allowed paths written the same way apart from lists written differently.
 */
const sameAllowed = Schema.toEquivalence(AllowedPathsOptionsSchema.fields.allowOnly);

/**
 * The globs of the options, or none when they are in a file, which a configuration cannot compare when it loads.
 */
const writtenGlobs = (options: AllowedPathsOptions): Option.Option<readonly string[]> => {
  if (Predicate.hasProperty(options.allowOnly, 'file')) {
    return Option.none();
  }

  return Option.some(options.allowOnly);
};

/**
 * The ways the local globs loosen the extended configuration's: a glob the extended entry does not allow, or a file
 * of globs where the extended entry has another list, which cannot be compared.
 */
const globLoosenings = (central: AllowedPathsOptions, local: AllowedPathsOptions): readonly string[] => {
  const written = Option.all({
    central: writtenGlobs(central),
    local: writtenGlobs(local),
  });

  if (Option.isSome(written)) {
    return Array.map(Array.difference(written.value.local, written.value.central), (glob) => {
      return `allows ${glob}`;
    });
  }

  if (sameAllowed(central.allowOnly, local.allowOnly)) {
    return [];
  }

  return ['changes allowOnly to or from a file of globs; keep it as the extended configuration has it'];
};

/**
 * The ways local options loosen the extended configuration's: a glob the extended entry does not allow, changes
 * allowed outside the folder where it refused them, and links no longer resolved.
 */
const allowLoosenings = (central: AllowedPathsOptions, local: AllowedPathsOptions) => {
  const widened = globLoosenings(central, local);

  return [...widened, ...(central.outsideRoot === 'deny' && local.outsideRoot === 'allow' ? ['allows changes outside the folder it works in'] : []), ...(central.resolveSymlinks && !local.resolveSymlinks ? ['no longer resolves symbolic links'] : [])];
};

/**
 * The constructor `allowed-paths` (P7): `{ "use": "allowed-paths", "id": "…", "stack": "kustomize", "options": {
 * "allowOnly": ["apps/**", "clusters/**"] } }` refuses a change, through the editing tools or Bash, inside the folder
 * the Policy works in that none of the globs matches, judged where the file system puts it (`..` taking the physical
 * parent, every symbolic link followed, a missing tail as written) unless `resolveSymlinks` is `false`. A change
 * outside that folder is allowed unless `outsideRoot` is `deny`. It fails closed, which with a `stack` means closed in
 * that stack only: elsewhere it does not run. `allowOnly` is a list of globs or `{ "file": … }`, a file of globs (a
 * path that starts with `./` or `../` is read from the folder of the configuration file that names the entry). An
 * extending configuration may narrow the globs but not widen them.
 */
export const ALLOWED_PATHS = builtInConstructor({
  decide: ({ allowedPathsRule }, options, entry) => {
    return allowedPathsRule(options, entry);
  },
  failMode: 'closed',
  loosenings: allowLoosenings,
  matchers: Function.constant({
    events: ['PreToolUse'],
    tools: ['Bash', ...EDITING_TOOLS],
  }),
  name: 'allowed-paths',
  options: AllowedPathsOptionsSchema,
  rules: () => {
    return import('#src/features/paths/lib/allowed-paths-rule.ts');
  },
  timeout: Duration.seconds(2),
});

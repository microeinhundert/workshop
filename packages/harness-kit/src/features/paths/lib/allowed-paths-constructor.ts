import { Array, Duration, Effect, Function, Schema } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';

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
  allowOnly: Schema.NonEmptyArray(GlobSchema).annotate({
    description: 'Globs relative to the folder the Policy works in; a change inside it that none matches is refused.',
  }),
  hint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The step that clears a refusal, in place of the kit's own.",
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
export const ALLOWED_PATHS = builtInConstructor({
  decide: ({ allowedPathsRule }, options) => {
    return allowedPathsRule(options);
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

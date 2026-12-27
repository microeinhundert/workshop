// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

/**
 * The options of the main-checkout-commands Policy, as a configuration writes them. Each option's meaning and default
 * are on the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`)
 * and the docs site's option tables render.
 */
export const MainCheckoutCommandsOptionsSchema = Schema.Struct({
  decision: Schema.Literals(['ask', 'deny'])
    .annotate({
      description: 'What the Policy answers for a command that runs in the main checkout: `deny` refuses it, `ask` lets the user confirm it (`deny` when absent).',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed<'deny'>('deny'))),
  paths: Schema.Literals(['ignore', 'refuse'])
    .annotate({
      description:
        "What the Policy answers for a command that runs outside the main checkout but names a path in its own files, as an argument (`cat /repo/src/a.ts`, `--outDir=/repo/dist`, `../../src`) or a redirection (`> /repo/notes.txt`): `ignore` judges only the folders commands run in, `refuse` answers as `decision` says, with the same path in the worktree as the fix. The main checkout's git dir, a worktree and any path outside the repository stay allowed (`ignore` when absent).",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed<'ignore'>('ignore'))),
  unknown: Schema.Literals(['allow', 'refuse'])
    .annotate({
      description:
        'What the Policy answers for a command it cannot judge (a folder named by a variable, a command substitution or `cd -`, a line that ends somewhere it cannot follow, a line the parser reads only in part): `allow` lets it through, `refuse` answers as `decision` says, with a fix that names a form it can judge, such as the folder written as an absolute path (`allow` when absent).',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed<'allow'>('allow'))),
});

/**
 * The options of the main-checkout-commands Policy.
 */
export type MainCheckoutCommandsOptions = typeof MainCheckoutCommandsOptionsSchema.Type;

/**
 * The ways the local options loosen the central ones: `ask` where the central ones deny, `allow` where they refuse a
 * command they cannot judge, and `ignore` where they refuse a path in the main checkout a command names.
 */
export const mainCheckoutCommandsLoosenings = (central: MainCheckoutCommandsOptions, local: MainCheckoutCommandsOptions) => {
  const decision = central.decision === 'deny' && local.decision === 'ask' ? ['decision: ask in place of deny'] : [];
  const unknown = central.unknown === 'refuse' && local.unknown === 'allow' ? ['unknown: allow in place of refuse'] : [];
  const paths = central.paths === 'refuse' && local.paths === 'ignore' ? ['paths: ignore in place of refuse'] : [];

  return [...decision, ...unknown, ...paths];
};

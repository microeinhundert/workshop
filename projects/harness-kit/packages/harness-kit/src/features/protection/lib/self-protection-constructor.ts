// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Effect, Function, Match, Result, Schema } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { type ProtectedArea, ProtectedAreaSchema } from '#src/features/protection/model/protected-areas.ts';

/**
 * An area that is guarded unless the configuration switches it off, described for the reference by what it holds.
 */
const guarded = (area: string) => {
  return Schema.Boolean.annotate({
    description: `Whether ${area} is guarded.`,
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true)));
};

/**
 * The options of `self-protection`, one switch per protected area, as a configuration writes them. Each option's
 * meaning and default are on the option itself, its `description` annotation and decoding default, which the reference
 * (`optionsReference`) and the docs site's option tables render.
 */
const SelfProtectionOptionsSchema = Schema.Struct({
  config: guarded('every file of the harness configuration, the ones it extends and the allow files of its overrides included,'),
  pluginHooks: guarded("a plugin's hook registration, any `hooks/hooks.json`,"),
  settings: guarded("Claude Code's `.claude/settings.json` and `settings.local.json`, in any `.claude` folder,"),
  state: guarded("harness-kit's session state"),
});

/**
 * The decoded options of `self-protection`.
 */
export type SelfProtectionOptions = typeof SelfProtectionOptionsSchema.Type;

/**
 * What each protected area is, as a refusal names it.
 */
export const describeArea = Match.type<ProtectedArea>().pipe(
  Match.when('config', Function.constant('a file of the harness configuration')),
  Match.when('settings', Function.constant("Claude Code's settings, which register the hooks")),
  Match.when('pluginHooks', Function.constant("a plugin's hook registration")),
  Match.when('state', Function.constant("the harness's session state")),
  Match.exhaustive,
);

/**
 * The ways local options loosen the extended configuration's: each area it switches off.
 */
const areaLoosenings = (central: SelfProtectionOptions, local: SelfProtectionOptions) => {
  return Array.filterMap(ProtectedAreaSchema.literals, (area) => {
    if (!central[area] || local[area]) {
      return Result.failVoid;
    }

    return Result.succeed(`no longer protects ${describeArea(area)} (${area})`);
  });
};

/**
 * `self-protection`, on by default: the agent may not write the harness configuration (every file of its `extend` chain
 * and the allow files of its overrides), Claude Code's settings, a plugin's `hooks/hooks.json` or the kit's session
 * state, through the edit tools or Bash (redirections, `tee`, `sed -i`, `perl -pi`, `cp`, `mv`, `install`, `rsync`,
 * `ln`, `dd of=`, `rm`, `truncate`, `touch`, `chmod`, `chown`, `find -fprint`, also behind wrappers and in `sh -c`),
 * and a language interpreter run on inline code or a readable script that names a protected file (`python3 x.py`,
 * `node -e`, a heredoc into `python3`), refused even when its code only reads, since the kit cannot see what it does;
 * reading through `Read`, `cat` or `grep` stays free. A configuration switches an area off with `<area>: false`; an
 * extending configuration may not. Its rule is `self-protection-rule.ts`.
 */
export const SELF_PROTECTION = builtInConstructor({
  decide: ({ selfProtectionRule }, options) => {
    return selfProtectionRule(options);
  },
  defaultId: PolicyIdSchema.make('self-protection'),
  failMode: 'closed',
  loosenings: areaLoosenings,
  matchers: Function.constant({
    events: ['PreToolUse'],
    tools: ['Bash', ...EDITING_TOOLS],
  }),
  name: 'self-protection',
  options: SelfProtectionOptionsSchema,
  rules: () => {
    return import('#src/features/protection/lib/self-protection-rule.ts');
  },
  timeout: Duration.seconds(2),
});

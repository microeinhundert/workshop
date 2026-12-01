import { Array, Duration, Effect, Function, Match, Result, Schema } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { type ProtectedArea, ProtectedAreaSchema } from '#src/features/protection/model/protected-areas.ts';

/**
 * An area that is guarded unless the configuration switches it off.
 */
const GUARDED = Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true)));

/**
 * The options of `self-protection`: one switch per protected area, each on unless set to `false`.
 */
const SelfProtectionOptionsSchema = Schema.Struct({
  config: GUARDED,
  pluginHooks: GUARDED,
  settings: GUARDED,
  state: GUARDED,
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
 * `self-protection`, on by default: the agent may not write the harness configuration (every file of its `extend`
 * chain and the allow files of its overrides), Claude Code's settings, a plugin's `hooks/hooks.json` or the kit's
 * session state, through the edit tools or Bash (redirections, `tee`, `sed -i`, `perl -pi`, `cp`, `mv`, `install`,
 * `rsync`, `ln`, `dd of=`, `rm`, `truncate`, `touch`, `chmod`, `chown`, `find -fprint`, also behind wrappers and in
 * `sh -c`); reading stays free. A configuration
 * switches an area off with `<area>: false`; an extending configuration may not. Its rule is `self-protection-rule.ts`.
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
  name: PolicyConstructorNameSchema.make('self-protection'),
  options: SelfProtectionOptionsSchema,
  rules: () => {
    return import('#src/features/protection/lib/self-protection-rule.ts');
  },
  timeout: Duration.seconds(2),
});

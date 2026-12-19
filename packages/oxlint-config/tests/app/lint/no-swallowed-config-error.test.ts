import { noSwallowedConfigError } from '#src/app/lint/no-swallowed-config-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedConfigError',
};

ruleTester.run('house/no-swallowed-config-error', noSwallowedConfigError, {
  invalid: [
    {
      code: "export const setting = Effect.fn(function* () { return yield* Config.String('NAME'); }); const value = Effect.ignore(setting());",
      errors: [ERROR],
      name: 'a module-level Effect.fn given its body directly, its call given to ignore',
    },
    {
      code: "const setting = Effect.fnUntraced(function* () { return yield* Config.String('NAME'); }); const value = setting().pipe(Effect.orElseSucceed(() => ''));",
      errors: [ERROR],
      name: 'a module-level Effect.fnUntraced, its call piped into orElseSucceed',
    },
    {
      code: "const trigger = Effect.gen(function* () { return yield* Config.String('npm_lifecycle_event').pipe(Config.option); }); const line = trigger.pipe(Effect.orElseSucceed(() => Option.none()));",
      errors: [ERROR],
      name: 'a module-level Effect.gen that reads Config, piped into orElseSucceed',
    },
    {
      code: "export const setting = Effect.fn('setting')(function* () { return yield* Config.String('NAME'); }); const value = Effect.ignore(setting());",
      errors: [ERROR],
      name: 'a module-level Effect.fn that reads Config, its call given to ignore data-first',
    },
    {
      code: "const agent = Config.option(Config.string('WIKIMEDIA_USER_AGENT')).pipe(Effect.orElseSucceed(() => Option.none()));",
      errors: [ERROR],
      name: 'a Config.option piped into orElseSucceed',
    },
    {
      code: "const agent = pipe(Config.string('NAME'), Effect.ignore);",
      errors: [ERROR],
      name: 'a Config piped into ignore',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.map(trim), Effect.catch(() => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a Config piped into catch after another step',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchTag('ConfigError', () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a Config piped into catchTag of ConfigError',
    },
    {
      code: "const agent = Effect.orElseSucceed(Config.string('NAME'), () => '');",
      errors: [ERROR],
      name: 'a Config given to orElseSucceed data-first',
    },
    {
      code: "import { Config as Settings, Effect as Fx } from 'effect'; const agent = Settings.string('NAME').pipe(Fx.orElseSucceed(() => ''));",
      errors: [ERROR],
      name: 'aliased imports',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.option);",
      errors: [ERROR],
      name: 'a Config piped into option',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.result);",
      errors: [ERROR],
      name: 'a Config piped into result',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchCause(() => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a Config piped into catchCause',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.ignoreCause);",
      errors: [ERROR],
      name: 'a Config piped into ignoreCause',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchTags({ ConfigError: () => Effect.succeed('') }));",
      errors: [ERROR],
      name: 'a Config piped into catchTags with a ConfigError handler',
    },
    {
      code: "const agent = Config.orElse(Config.string('NAME'), () => Config.succeed(''));",
      errors: [ERROR],
      name: 'Config.orElse, which catches every error',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Config.orElse(() => Config.succeed('')));",
      errors: [ERROR],
      name: 'Config.orElse as a pipe step',
    },
    {
      code: "const agent = Effect.catchTag(Config.string('NAME'), 'ConfigError', () => Effect.succeed(''));",
      errors: [ERROR],
      name: 'catchTag of ConfigError data-first',
    },
    {
      code: "const agent = Effect.catchTags(Config.string('NAME'), { ConfigError: () => Effect.succeed('') });",
      errors: [ERROR],
      name: 'catchTags with a ConfigError handler data-first',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchTag(['Other', 'ConfigError'], () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchTag with an array of tags that has ConfigError',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchTag('Other', () => Effect.succeed(''), () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchTag of another tag with an orElse fallback',
    },
    {
      code: "const agent = Effect.catchTag(Config.string('NAME'), 'Other', () => Effect.succeed(''), () => Effect.succeed(''));",
      errors: [ERROR],
      name: 'catchTag data-first with an orElse fallback',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchTags({ Other: () => Effect.succeed('') }, () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'catchTags of other tags with an orElse fallback',
    },
    {
      code: "const agent = Effect.catchTags(Config.string('NAME'), { Other: () => Effect.succeed('') }, () => Effect.succeed(''));",
      errors: [ERROR],
      name: 'catchTags data-first with an orElse fallback',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.exit);",
      errors: [ERROR],
      name: 'a Config piped into exit',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.match({ onFailure: () => '', onSuccess: trim }));",
      errors: [ERROR],
      name: 'a Config piped into match',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.matchEffect({ onFailure: () => Effect.succeed(''), onSuccess: Effect.succeed }));",
      errors: [ERROR],
      name: 'a Config piped into matchEffect',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.matchCause({ onFailure: () => '', onSuccess: trim }));",
      errors: [ERROR],
      name: 'a Config piped into matchCause',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchCauseFilter(isConfigCause, () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a Config piped into catchCauseFilter',
    },
    {
      code: "const agent = Config.string('NAME').pipe(Effect.catchCauseIf(isConfigCause, () => Effect.succeed('')));",
      errors: [ERROR],
      name: 'a Config piped into catchCauseIf',
    },
  ],
  valid: [
    "const agent = Config.string('NAME').pipe(Effect.catchTag(['Other', 'Another'], () => Effect.succeed('')));",
    "const agent = Effect.catchTag(Config.string('NAME'), 'Other', () => Effect.succeed(''));",
    "const agent = Effect.catchTags(Config.string('NAME'), { Other: () => Effect.succeed('') });",
    'const agent = Effect.exit(save(note));',
    "const agent = Config.string('NAME').pipe(Effect.catchTags({ Other: () => Effect.succeed('') }));",
    "const agent = Config.option(Config.string('NAME')).pipe(Effect.mapError(toConfigurationError));",
    "const agent = Config.string('NAME').pipe(Config.withDefault(''));",
    "const agent = Config.string('NAME').pipe(Effect.catchTag('Other', () => Effect.succeed('')));",
    'const fallback = load().pipe(Effect.orElseSucceed(() => none));',
    'const quiet = save(note).pipe(Effect.ignore);',
    "const load = Effect.gen(function* () { return yield* readNote('a'); }); const quiet = load.pipe(Effect.orElseSucceed(() => ''));",
    "const trigger = Effect.gen(function* () { return yield* Config.String('NAME').pipe(Config.option); }); const line = trigger.pipe(Effect.mapError(toConfigurationError));",
    "function build() { const local = Effect.gen(function* () { return yield* Config.String('NAME'); }); return local; } const quiet = load.pipe(Effect.ignore);",
  ],
});

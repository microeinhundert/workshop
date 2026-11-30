import { noSwallowedConfigError } from '#src/app/lint/no-swallowed-config-error.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'swallowedConfigError',
};

ruleTester.run('studio/no-swallowed-config-error', noSwallowedConfigError, {
  invalid: [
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
  ],
  valid: [
    "const agent = Config.string('NAME').pipe(Effect.catchTags({ Other: () => Effect.succeed('') }));",
    "const agent = Config.option(Config.string('NAME')).pipe(Effect.mapError(toConfigurationError));",
    "const agent = Config.string('NAME').pipe(Config.withDefault(''));",
    "const agent = Config.string('NAME').pipe(Effect.catchTag('Other', () => Effect.succeed('')));",
    'const fallback = load().pipe(Effect.orElseSucceed(() => none));',
    'const quiet = save(note).pipe(Effect.ignore);',
  ],
});

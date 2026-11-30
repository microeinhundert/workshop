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
  ],
  valid: [
    "const agent = Config.option(Config.string('NAME')).pipe(Effect.mapError(toConfigurationError));",
    "const agent = Config.string('NAME').pipe(Config.withDefault(''));",
    "const agent = Config.string('NAME').pipe(Effect.catchTag('Other', () => Effect.succeed('')));",
    'const fallback = load().pipe(Effect.orElseSucceed(() => none));',
    'const quiet = save(note).pipe(Effect.ignore);',
  ],
});

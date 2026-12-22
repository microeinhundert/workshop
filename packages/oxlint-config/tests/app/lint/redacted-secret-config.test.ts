import { redactedSecretConfig } from '#src/app/lint/redacted-secret-config.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each plain-text credential reports.
 */
const ERROR = {
  messageId: 'plainSecret',
};

ruleTester.run('house/redacted-secret-config', redactedSecretConfig, {
  invalid: [
    {
      code: "import { Config } from 'effect'; const key = Config.String('ANTHROPIC_API_KEY');",
      errors: [ERROR],
    },
    {
      code: "import { Config } from 'effect'; const token = Config.NonEmptyString('MIGRATION_TOKEN');",
      errors: [ERROR],
    },
    {
      code: "import { Config } from 'effect'; const SECRET_VARIABLE = 'SESSION_SECRET'; const secret = Config.String(SECRET_VARIABLE);",
      errors: [ERROR],
    },
    {
      code: "import { String as ConfigString } from 'effect/Config'; const password = ConfigString('DATABASE_PASSWORD');",
      errors: [ERROR],
    },
    {
      code: "import * as effect from 'effect'; const token = effect.Config.String('token');",
      errors: [ERROR],
    },
    {
      code: "import { Config } from 'effect'; const key = Config.String('apiKey');",
      errors: [ERROR],
    },
    {
      code: "import { Config } from 'effect'; const token = Config.String('githubAccessToken');",
      errors: [ERROR],
    },
    {
      code: "import { Config } from 'effect'; const dsn = Config.option(Config.String('SENTRY_DSN'));",
      errors: [ERROR],
    },
    {
      code: "import { Config } from 'effect'; const proxy = Config.String('https_proxy');",
      errors: [ERROR],
    },
    {
      code: "import { Config, Schema } from 'effect'; const token = Config.schema(Schema.NonEmptyString, 'MIGRATION_TOKEN');",
      errors: [ERROR],
    },
    {
      code: "import { Config, Schema } from 'effect'; const TokenSchema = Schema.String; const token = Config.option(Config.schema(TokenSchema, 'sessionSecret'));",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Config } from 'effect'; const key = Config.Redacted('ANTHROPIC_API_KEY');",
    "import { Config } from 'effect'; const origin = Config.String('SITE_ORIGIN');",
    "import { Config } from 'effect'; const keyboard = Config.String('KEYBOARD_LAYOUT');",
    "import { Config } from 'effect'; const name = Config.String(variableName);",
    "import { Config } from 'other'; const key = Config.String('ANTHROPIC_API_KEY');",
    "import { Config, Schema } from 'effect'; const token = Config.option(Config.schema(Schema.Redacted(MigrationTokenSchema), 'MIGRATION_TOKEN'));",
    "import { Config, Schema } from 'effect'; const KeySchema = Schema.Redacted(EncryptionKeySchema); const key = Config.schema(KeySchema, 'CREDENTIAL_ENCRYPTION_KEY');",
    "import { Config, Schema } from 'effect'; const origin = Config.schema(Schema.URL, 'SITE_ORIGIN');",
    "import { Config } from 'effect'; const monkey = Config.String('monkeyName');",
    "import { Config } from 'effect'; const dsn = Config.option(Config.Redacted('SENTRY_DSN'));",
  ],
});

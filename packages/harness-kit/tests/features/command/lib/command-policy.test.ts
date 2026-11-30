import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Option, Predicate, type Schema } from 'effect';

import { COMMAND_POLICY_CONSTRUCTOR } from '#src/features/command/lib/command-policy-constructor.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { decisionText, screen, screenTags } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A table for a stand-in tool, `deploytool`, with every list.
 */
const TABLE = {
  allow: ['status', 'plan'],
  default: 'ask',
  deny: ['destroy', 'state rm'],
  globalValueFlags: ['--workspace', '-w'],
  local: ['version'],
  tool: 'deploytool',
};

layer(SESSION_STATE_LAYER)('The command Policy', (it) => {
  it.effect('is a built-in constructor named command-policy that fails closed', () => {
    return Effect.sync(() => {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'command-policy';
      });

      assert.deepStrictEqual(
        Option.map(found, ({ failMode }) => {
          return failMode;
        }),
        Option.some('closed'),
      );
    });
  });

  it.effect('denies a deny entry, allows an allow entry and asks for one on no list, matching each as a prefix of the words', () => {
    return Effect.gen(function* () {
      const decisions = yield* screenTags(TABLE, ['deploytool destroy web', 'deploytool -w prod state rm x', 'deploytool status --json', 'deploytool apply']);

      assert.deepStrictEqual(decisions, ['Deny', 'Deny', 'Allow', 'Ask']);
    });
  });

  it.effect('lets every other call and every other program through', () => {
    return Effect.gen(function* () {
      const decision = yield* screen(TABLE, 'git status && echo deploytool destroy');

      assert.deepStrictEqual(decision, DecisionSchema.cases.Allow.make({}));
    });
  });

  it.effect('reads a list file, one entry per line with # comments, relative to the Policy root', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'lists/deny.txt': '# refused verbs\ndestroy   # wipes everything\n\nstate rm\n',
      });

      const decisions = yield* screenTags(
        {
          ...TABLE,
          deny: {
            file: 'lists/deny.txt',
          },
        },
        ['deploytool destroy', 'deploytool state rm a', 'deploytool state list'],
        {
          root,
        },
      );

      assert.deepStrictEqual(decisions, ['Deny', 'Deny', 'Ask']);
    });
  });

  it.effect('refuses a configuration whose production pattern is not a regular expression', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        screen(
          {
            production: ['prod-('],
            tool: 'deploytool',
          },
          'deploytool plan',
        ),
      );

      assert.include(failure.message, 'a regular expression');
    });
  });

  it.effect('fails with ProductionListInvalid, naming the file, when a production list file holds a line that is not a regular expression', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'lists/production.txt': '# production contexts\n^live-\nprod-(\n',
      });

      const failure = yield* Effect.flip(
        screen(
          {
            context: {
              flag: '--target',
            },
            production: {
              file: 'lists/production.txt',
            },
            tool: 'deploytool',
          },
          'deploytool --target live-eu plan',
          {
            root,
          },
        ),
      );

      assert.deepStrictEqual(Predicate.isTagged(failure, 'ProductionListInvalid'), true);
      assert.include(failure.message, `${root}/lists/production.txt`);
    });
  });

  it.effect('reads a list file in the home folder, and fails when a list file cannot be read, so its fail mode answers', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory({
        'lists/allow.txt': 'apply\n',
      });

      const allowed = yield* screenTags(
        {
          ...TABLE,
          allow: {
            file: '~/lists/allow.txt',
          },
        },
        ['deploytool apply'],
        {
          environment: {
            HOME: home,
          },
        },
      );

      const missing = yield* Effect.flip(
        screen(
          {
            ...TABLE,
            allow: {
              file: 'missing.txt',
            },
          },
          'deploytool apply',
          {
            root: home,
          },
        ),
      );

      assert.deepStrictEqual(allowed, ['Allow']);
      assert.include(missing.message, 'missing.txt');
    });
  });

  it.effect('applies deny before local, local before the production context, and allow before the default', () => {
    return Effect.gen(function* () {
      const table = {
        allow: ['state'],
        context: {
          flag: '--target',
        },
        default: 'deny',
        deny: ['state rm'],
        local: ['state', 'version'],
        production: ['^live-'],
        tool: 'deploytool',
      };

      const decisions = yield* screenTags(table, ['deploytool --target live-eu state rm x', 'deploytool --target live-eu state list', 'deploytool --target live-eu plan', 'deploytool --target test-eu plan', 'deploytool --target test-eu state show']);

      assert.deepStrictEqual(decisions, ['Deny', 'Allow', 'Deny', 'Deny', 'Allow']);
    });
  });

  it.effect('counts an unknown context as the configured one, and as production without it', () => {
    return Effect.gen(function* () {
      const table = {
        allow: ['plan'],
        context: {
          flag: '--target',
        },
        production: ['^live-'],
        tool: 'deploytool',
      };

      const configured = yield* screenTags(
        {
          ...table,
          context: {
            flag: '--target',
            unknown: 'test-default',
          },
        },
        ['deploytool plan'],
      );

      const unconfigured = yield* screenTags(table, ['deploytool plan']);

      assert.deepStrictEqual([configured, unconfigured], [['Allow'], ['Deny']]);
    });
  });

  it.effect('replaces the fields of a preset with those written beside it', () => {
    return Effect.gen(function* () {
      const decision = yield* screen(
        {
          default: 'ask',
          message: 'Ask the platform team.',
          preset: 'kubectl',
          production: ['^live-'],
        },
        'kubectl --context prod-like frobnicate',
      );

      const denied = yield* screen(
        {
          message: 'Ask the platform team.',
          preset: 'kubectl',
        },
        'kubectl --context dev delete pod web-1',
      );

      assert.strictEqual(decision._tag, 'Ask');
      assert.include(decisionText(denied), 'Fix: Ask the platform team.');
    });
  });

  it.effect('expresses an allow-list for an agent type: a table without a tool matches each command from its program, and runs for that agent only', () => {
    return Effect.gen(function* () {
      const options: Schema.JsonObject = {
        agentTypes: ['verifier'],
        allow: ['npm test', 'npm run lint', 'git status', 'git diff'],
        default: 'deny',
      };

      const rule = yield* Effect.fromResult(COMMAND_POLICY_CONSTRUCTOR.requireRule(options));

      const decisions = yield* screenTags(options, ['npm test -- --run', 'git status && git diff HEAD', 'npm test; git push', 'rm -rf dist']);

      assert.deepStrictEqual([rule.agentTypes, decisions], [['verifier'], ['Allow', 'Allow', 'Deny', 'Deny']]);
    });
  });

  it.effect('refuses a line that writes a file when the table denies writes, for an agent that may only read', () => {
    return Effect.gen(function* () {
      const options: Schema.JsonObject = {
        allow: ['npm run check', 'git diff'],
        default: 'deny',
        denyWrites: true,
      };

      const decisions = yield* screenTags(options, ['npm run check > checks.txt', 'git diff >> /tmp/changes', 'npm run check 2>&1', 'npm run check 2>/dev/null', 'npm run check', 'npm run check >"$(echo out"']);

      const unguarded = yield* screenTags(
        {
          allow: ['npm run check'],
          default: 'deny',
        },
        ['npm run check > checks.txt'],
      );

      const refused = yield* screen(options, 'npm run check > checks.txt');

      assert.deepStrictEqual([decisions, unguarded], [['Deny', 'Deny', 'Allow', 'Allow', 'Allow', 'Deny'], ['Allow']]);
      assert.include(decisionText(refused), '`npm run check > checks.txt` writes /work/repository/checks.txt through a > redirection');
    });
  });

  it.effect('matches * as every command of the tool', () => {
    return Effect.gen(function* () {
      const decisions = yield* screenTags(
        {
          deny: ['*'],
          tool: 'deploytool',
        },
        ['deploytool', 'deploytool status', 'other status'],
      );

      assert.deepStrictEqual(decisions, ['Deny', 'Deny', 'Allow']);
    });
  });
});

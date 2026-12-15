import { assert, describe, it } from '@effect/vitest';

import { noEffectFnPipeWrapper } from '#src/app/lint/no-effect-fn-pipe-wrapper.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'pipedEffectFn',
};

/**
 * The module-level function every case wraps.
 */
const CHAIN = "const chainConfig = Effect.fn('chainConfig')(function* (file: string) { return yield* read(file); });";

ruleTester.run('house/no-effect-fn-pipe-wrapper', noEffectFnPipeWrapper, {
  invalid: [
    {
      code: `${CHAIN} export const loadConfig = (file: string) => chainConfig(file).pipe(Effect.timeoutOrElse({ duration: limit, orElse: giveUp }));`,
      errors: [ERROR],
      name: 'an exported arrow with an expression body',
    },
    {
      code: `${CHAIN} export const loadConfig = (file: string) => { return chainConfig(file).pipe(Effect.timeout(limit)); };`,
      errors: [ERROR],
      name: 'a block body that only returns the pipe',
    },
    {
      code: `const chainConfig = Effect.fn('chainConfig')(function* (file: string, mode: string) { return yield* read(file, mode); }); export const loadConfig = (file: string, mode: string) => chainConfig(file, mode).pipe(Effect.timeout(limit));`,
      errors: [ERROR],
      name: 'a wrapper that forwards several parameters',
    },
    {
      code: `${CHAIN} const loadConfig = (file: string) => pipe(chainConfig(file), Effect.timeout(limit));`,
      errors: [ERROR],
      name: 'a private arrow and the pipe function',
    },
    {
      code: 'const chainConfig = Effect.fnUntraced(function* (file: string) { return yield* read(file); }); export function loadConfig(file: string) { return chainConfig(file).pipe(Effect.timeout(limit)); }',
      errors: [ERROR],
      name: 'a function declaration over Effect.fnUntraced',
    },
    {
      code: 'const chainConfig = Effect.fnUntracedEager(function* (file: string) { return yield* read(file); }); export function loadConfig(file: string) { return chainConfig(file).pipe(Effect.timeout(limit)); }',
      errors: [ERROR],
      name: 'a function declaration over Effect.fnUntracedEager',
    },
  ],
  valid: [
    `${CHAIN} export const loadConfig = Effect.fn('chainConfig')(function* (file: string) { return yield* read(file); }, Effect.timeout(limit));`,
    `${CHAIN} export const loadConfig = (file: string) => chainConfig(file);`,
    `${CHAIN} export const loadConfig = (file: string) => { const limit = limits(file); return chainConfig(file).pipe(Effect.timeout(limit)); };`,
    `${CHAIN} export const loadConfig = (file: string) => other(file).pipe(Effect.timeout(limit));`,
    `${CHAIN} export const loadConfig = (file: string) => chainConfig(file).pipe(Effect.timeout(limit), Effect.runPromise);`,
    `${CHAIN} export const loadConfig = (file: string) => chainConfig(file).other(Effect.timeout(limit));`,
    'const chainConfig = (file: string) => read(file); export const loadConfig = (file: string) => chainConfig(file).pipe(Effect.timeout(limit));',
    `${CHAIN} export const loadConfig = (file: string) => chainConfig(file).pipe(Effect.timeout(limit)); export const reloadConfig = (file: string) => chainConfig(file);`,
    `${CHAIN} export const loadConfig = (file: string) => chainConfig(file).pipe(Effect.timeout(limit)); export const reloadConfig = (file: string) => chainConfig(file).pipe(Effect.retry(policy));`,
    "export const chainConfig = Effect.fn('chainConfig')(function* (file: string) { return yield* read(file); }); export const loadConfig = (file: string) => chainConfig(file).pipe(Effect.timeout(limit));",
    `${CHAIN} export { chainConfig }; export const loadConfig = (file: string) => chainConfig(file).pipe(Effect.timeout(limit));`,
    `${CHAIN} export const loadConfig = (file: string, limit: Duration) => chainConfig(file).pipe(Effect.timeout(limit));`,
    `${CHAIN} export const loadConfig = (file: string) => chainConfig(file, other).pipe(Effect.timeout(limit));`,
    `${CHAIN} export const loadConfig = (file: string, extra: string) => chainConfig(extra, file).pipe(Effect.timeout(limit));`,
    `${CHAIN} test('loads', () => chainConfig('a').pipe(Effect.timeout(limit)));`,
  ],
});

describe('house/no-effect-fn-pipe-wrapper message', () => {
  it('says why an exported wrapper is not reported', () => {
    assert.include(messageOf(noEffectFnPipeWrapper, 'pipedEffectFn'), 'An exported function is not reported');
  });

  it('says what to do about an exported wrapper', () => {
    assert.include(messageOf(noEffectFnPipeWrapper, 'pipedEffectFn'), 'export the `Effect.fn` function itself');
  });
});

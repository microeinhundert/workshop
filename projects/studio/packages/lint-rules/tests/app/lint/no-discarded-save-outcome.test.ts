import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { noDiscardedSaveOutcome } from '#src/app/lint/no-discarded-save-outcome.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'discardedOutcome',
};

ruleTester.run('studio/no-discarded-save-outcome', noDiscardedSaveOutcome, {
  invalid: [
    {
      code: 'const run = function* () { const generations = yield* Generations; yield* generations.save(generation.delete(now)); };',
      errors: [ERROR],
      name: 'a save of the generation repository as a statement of its own',
    },
    {
      code: 'const run = function* () { yield* ports.generations.save(record); };',
      errors: [ERROR],
      name: 'a save of a repository read from another object',
    },
  ],
  valid: [
    {
      code: 'const run = function* () { const outcome = yield* generations.save(record); return outcome; };',
      name: 'a save whose outcome is bound',
    },
    {
      code: 'const run = function* () { return yield* generations.save(record); };',
      name: 'a save whose outcome is returned',
    },
    {
      code: 'const run = function* () { yield* Effect.asVoid(generations.save(record)); };',
      name: 'a save whose outcome is discarded by name',
    },
    {
      code: 'const run = function* () { yield* generations.save(record); };',
      filename: 'tests/features/generations/api/sql-generations.test.ts',
      name: 'a save that arranges a test',
    },
    {
      code: 'const run = function* () { yield* credentials.save(key); };',
      name: 'a save of another repository',
    },
    {
      code: 'const run = function* () { yield* generations.claim(record); };',
      name: 'another write of the generation repository',
    },
    {
      code: 'const run = function* () { yield* saveLiveRecord(record); };',
      name: 'a save that fails for a deleted or missing record',
    },
  ],
});

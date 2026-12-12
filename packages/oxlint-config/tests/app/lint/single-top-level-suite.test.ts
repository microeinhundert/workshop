import { assert, describe, it } from '@effect/vitest';

import { singleTopLevelSuite } from '#src/app/lint/single-top-level-suite.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each further top-level suite reports.
 */
const ERROR = {
  messageId: 'secondSuite',
};

describe('house/single-top-level-suite', () => {
  it('points a service that differs per case at one layer over a scripted operation', () => {
    const message = messageOf(singleTopLevelSuite, 'secondSuite');

    assert.include(message, '`scriptedEffect`');
    assert.include(message, '`answerNext`');
    assert.include(message, '`answerAlways`');
    assert.include(message, 'rather than one file per script');
  });

  ruleTester.run('house/single-top-level-suite', singleTopLevelSuite, {
    invalid: [
      {
        code: "import { describe, it } from '@effect/vitest'; describe('Drafts', () => { it('reads', read); }); describe('Draft copy', () => { it('names', name); });",
        errors: [ERROR],
      },
      {
        code: "import { describe as suite } from '@effect/vitest'; suite('Drafts', cases); suite('Draft copy', cases); suite('Draft ids', cases);",
        errors: [ERROR, ERROR],
      },
      {
        code: "import { describe, layer } from '@effect/vitest'; layer(TestLayer)('Drafts', cases); describe('Draft copy', cases);",
        errors: [ERROR],
      },
      {
        code: "import { describe, it } from '@effect/vitest'; describe('Drafts', cases); it.layer(TestLayer)('Draft store', cases);",
        errors: [ERROR],
      },
      {
        code: "import { describe } from '@effect/vitest'; describe('Drafts', cases); describe.each([{ kind: 'single' }])('$kind drafts', cases);",
        errors: [ERROR],
      },
      {
        code: "import { describe } from '@effect/vitest'; describe('Drafts', cases); describe.skip('Draft copy', cases);",
        errors: [ERROR],
      },
      {
        code: "describe('Drafts', cases); describe('Draft copy', cases);",
        errors: [ERROR],
      },
    ],
    valid: [
      "import { describe, it } from '@effect/vitest'; describe('Drafts', () => { describe('copy', cases); describe('ids', cases); it('reads', read); });",
      "import { it, layer } from '@effect/vitest'; layer(TestLayer)('Drafts', (it) => { it.layer(StoreLayer)('store', cases); });",
      "import { describe } from '@effect/vitest'; const cases = () => {}; describe('Drafts', cases);",
      "ruleTester.run('atlas/drafts', rule, { invalid: [], valid: [] }); ruleTester.run('atlas/draft-copy', rule, { invalid: [], valid: [] });",
      "import { it } from '@effect/vitest'; it('reads', read); it('names', name);",
      "const describe = (name: string) => { return name; }; describe('Drafts'); describe('Draft copy');",
    ],
  });
});

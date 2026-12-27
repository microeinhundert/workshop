import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import type { FailureClass } from '#src/shared/model/failure-class.ts';
import { npmCodeClass, npmErrorCode } from '#src/shared/model/npm-failure-class.ts';

describe('the failure class of an npm command', () => {
  it.each<{
    readonly code: Option.Option<string>;
    readonly output: string;
    readonly title: string;
  }>([
    {
      code: Option.some('E403'),
      output: 'npm error code E403\nnpm error 403 Forbidden - PUT https://registry.npmjs.org/-/package/@acme%2fwidgets/dist-tags/latest\n',
      title: 'the code line npm prints',
    },
    {
      code: Option.some('ENEEDAUTH'),
      output: '{\n  "error": {\n    "code": "ENEEDAUTH",\n    "summary": "This command requires you to be logged in."\n  }\n}\n',
      title: 'the code of the JSON npm prints under --json',
    },
    {
      code: Option.none(),
      output: 'Segmentation fault\n',
      title: 'nothing where npm printed no code',
    },
  ])('reads $title', ({ code, output }) => {
    assert.deepStrictEqual(npmErrorCode(output), code);
  });

  it.each<{
    readonly code: Option.Option<string>;
    readonly expected: FailureClass;
  }>([
    {
      code: Option.some('E503'),
      expected: 'transient',
    },
    {
      code: Option.some('E429'),
      expected: 'transient',
    },
    {
      code: Option.some('ETIMEDOUT'),
      expected: 'transient',
    },
    {
      code: Option.some('ECONNRESET'),
      expected: 'transient',
    },
    {
      code: Option.some('EAI_AGAIN'),
      expected: 'transient',
    },
    {
      code: Option.some('E403'),
      expected: 'actionable',
    },
    {
      code: Option.some('ENEEDAUTH'),
      expected: 'actionable',
    },
    {
      code: Option.none(),
      expected: 'actionable',
    },
  ])('classes the npm code $code as $expected', ({ code, expected }) => {
    assert.strictEqual(npmCodeClass(code), expected);
  });
});

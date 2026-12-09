import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { type FailureClass, gitHubStatusClass, npmCodeClass, npmErrorCode } from '#src/shared/model/platform-failure-class.ts';

describe('platform failure class', () => {
  it.each<{
    readonly expected: FailureClass;
    readonly rateLimitRemaining: Option.Option<string>;
    readonly status: number;
  }>([
    {
      expected: 'transient',
      rateLimitRemaining: Option.none(),
      status: 502,
    },
    {
      expected: 'transient',
      rateLimitRemaining: Option.none(),
      status: 429,
    },
    {
      expected: 'transient',
      rateLimitRemaining: Option.some('0'),
      status: 403,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.some('4999'),
      status: 403,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.none(),
      status: 401,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.none(),
      status: 404,
    },
    {
      expected: 'actionable',
      rateLimitRemaining: Option.none(),
      status: 422,
    },
  ])('classes GitHub answering $status as $expected', ({ expected, rateLimitRemaining, status }) => {
    assert.strictEqual(gitHubStatusClass(status, rateLimitRemaining), expected);
  });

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

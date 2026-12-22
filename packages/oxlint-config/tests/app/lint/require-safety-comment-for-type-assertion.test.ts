import { requireSafetyCommentForTypeAssertion } from '#src/app/lint/require-safety-comment-for-type-assertion.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'missingSafetyComment',
};

// The markers a package names itself.
ruleTester.run('house/require-safety-comment-for-type-assertion', requireSafetyCommentForTypeAssertion, {
  invalid: [
    {
      code: '// SAFETY: This marker is not configured.\nconst value = input as User;',
      errors: [ERROR],
      options: [
        {
          markers: ['INVARIANT'],
        },
      ],
    },
    {
      code: '// INVARIANT:   \nconst value = input as User;',
      errors: [ERROR],
      options: [
        {
          markers: ['INVARIANT'],
        },
      ],
    },
  ],
  valid: [
    {
      code: '// INVARIANT: The caller parsed this value.\nconst value = input as User;',
      options: [
        {
          markers: ['INVARIANT'],
        },
      ],
    },
    {
      code: '// SAFETY: The caller parsed this value.\nconst value = input as User;',
      options: [
        {
          markers: ['INVARIANT', 'SAFETY'],
        },
      ],
    },
    {
      code: '// SAFE+: The caller parsed this value.\nconst value = input as User;',
      options: [
        {
          markers: ['SAFE+'],
        },
      ],
    },
  ],
});

ruleTester.run('house/require-safety-comment-for-type-assertion', requireSafetyCommentForTypeAssertion, {
  invalid: [
    {
      code: 'const id = value as UserId;',
      errors: [ERROR],
    },
    {
      code: 'const id = <UserId>value;',
      errors: [ERROR],
    },
    {
      code: 'const id = value as UserId; // SAFETY: Too late.',
      errors: [ERROR],
    },
    {
      code: '// This cast seems fine.\nconst id = value as UserId;',
      errors: [ERROR],
    },
    {
      code: '// SAFETY:\nconst id = value as UserId;',
      errors: [ERROR],
    },
    {
      code: '// SAFETY:   \nconst id = value as UserId;',
      errors: [ERROR],
    },
    {
      code: 'const id = /* SAFETY: */ value as UserId;',
      errors: [ERROR],
    },
    {
      code: 'export const id = value as UserId;',
      errors: [ERROR],
    },
    {
      code: '// This is not a safety justification.\nexport const id = value as UserId;',
      errors: [ERROR],
    },
    {
      code: '// SAFETY: The parser established the UserId invariant.\nfunction parse() {\nif (value as boolean) {\ngo();\n}\n}',
      errors: [ERROR],
      name: 'an assertion in a nested statement under an outer comment',
    },
    {
      code: '// SAFETY: The parser established the UserId invariant.\nconst parse = () => {\nconst id = value as UserId;\nreturn id;\n};',
      errors: [ERROR],
      name: 'an assertion in a nested declaration under an outer comment',
    },
  ],
  valid: [
    'const values = [1, 2] as const;',
    "const value = <const>{ id: 'one' };",
    '// SAFETY: The parser established the UserId invariant.\nconst id = value as UserId;',
    'function parse(): UserId {\n// SAFETY: Validation above established the UserId invariant.\nreturn value as UserId;\n}',
    'const id = /* SAFETY: Validation established the invariant. */ value as UserId;',
    '// SAFETY: The parser established the exported UserId invariant.\nexport const id = value as UserId;',
    '/* SAFETY:\n * The parser established the exported UserId invariant.\n */\nexport const id = value as UserId;',
    'class Session {\n// SAFETY: The parser established the UserId invariant.\nreadonly id = value as UserId;\n}',
    'function fail() {\n// SAFETY: Every rejection of the client is a Failure.\nthrow error as Failure;\n}',
    '// SAFETY: The parser established the UserId invariant.\nconst ids = values.map((value) => value as UserId);',
  ],
});

import { memberDocOnMember } from '#src/app/lint/member-doc-on-member.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/member-doc-on-member', memberDocOnMember, {
  invalid: [
    {
      code: '/**\n * The tool:\n *\n * - `name`: the command a person runs.\n * - `noun`: what a message calls it.\n */\nexport interface Tool {\n  readonly name: string;\n  readonly noun: string;\n}',
      errors: [
        {
          data: {
            member: 'name',
            type: 'Tool',
          },
          messageId: 'memberDoc',
        },
        {
          data: {
            member: 'noun',
            type: 'Tool',
          },
          messageId: 'memberDoc',
        },
      ],
      name: 'a list of the members in the comment of an exported interface',
    },
    {
      code: '/**\n * Options of the dialog: its name as `props` and what it holds.\n */\ninterface DialogOptions {\n  readonly props: string;\n  readonly view: string;\n}',
      errors: [
        {
          data: {
            member: 'props',
            type: 'DialogOptions',
          },
          messageId: 'memberDoc',
        },
      ],
      name: 'a sentence that names one member',
    },
    {
      code: '/**\n * A checkout, with its `branch?` when one is checked out.\n */\ntype Checkout = {\n  readonly branch?: string;\n  readonly root: string;\n};',
      errors: [
        {
          data: {
            member: 'branch',
            type: 'Checkout',
          },
          messageId: 'memberDoc',
        },
      ],
      name: 'an optional member of an object type alias',
    },
    {
      code: "/**\n * A run, which `stop` ends.\n */\ninterface Run {\n  stop(): void;\n  readonly 'id': string;\n}",
      errors: [
        {
          data: {
            member: 'stop',
            type: 'Run',
          },
          messageId: 'memberDoc',
        },
      ],
      name: 'a method signature',
    },
  ],
  valid: [
    '/**\n * The tool the foundation works for.\n */\nexport interface Tool {\n  /**\n   * The command a person runs (`name config check`).\n   */\n  readonly name: string;\n}',
    '/**\n * A pair, unlike `Tuple`.\n */\ninterface Pair {\n  readonly first: string;\n}',
    '/**\n * Names `first` of another type.\n */\ntype Alias = Pair;',
    '// The `name` of the tool.\ninterface Tool {\n  readonly name: string;\n}',
    '/**\n * A table keyed by `key`.\n */\ninterface Table {\n  readonly [key: string]: string;\n}',
  ],
});

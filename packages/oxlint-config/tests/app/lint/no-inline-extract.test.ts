import { noInlineExtract } from '#src/app/lint/no-inline-extract.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'inlineExtract',
};

ruleTester.run('house/no-inline-extract', noInlineExtract, {
  invalid: [
    {
      code: "const handle = (event: Extract<Event, { readonly _tag: 'Started' }>) => event;",
      errors: [ERROR],
      name: 'a parameter annotation',
    },
    {
      code: "const handle = (event: Event): Extract<Event, { readonly _tag: 'Started' }> => event;",
      errors: [ERROR],
      name: 'a result annotation',
    },
    {
      code: "function handle(events: readonly Extract<Event, { readonly _tag: 'Started' }>[]) {}",
      errors: [ERROR],
      name: 'an array of the member in a function declaration',
    },
    {
      code: "const handle = ({ event }: { event: Extract<Event, { readonly _tag: 'Started' }> }) => event;",
      errors: [ERROR],
      name: 'a property of an inline parameter type',
    },
  ],
  valid: [
    {
      code: "type Started = Extract<Event, { readonly _tag: 'Started' }>; const handle = (event: Started) => event;",
      name: 'a module-level alias',
    },
    {
      code: 'const handle = (event: Extract<Event, Started>) => event;',
      name: 'a named member as the second argument',
    },
    {
      code: "const event: Extract<Event, { readonly _tag: 'Started' }> = start();",
      name: 'a variable annotation, which no signature holds',
    },
    {
      code: "const handle = (event: Exclude<Event, { readonly _tag: 'Started' }>) => event;",
      name: 'another utility type',
    },
  ],
});

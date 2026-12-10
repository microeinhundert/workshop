import { preferTaggedEnum } from '#src/app/lint/prefer-tagged-enum.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/prefer-tagged-enum', preferTaggedEnum, {
  invalid: [
    {
      code: "import { Data } from 'effect'; type Build = { readonly _tag: 'Running' } | { readonly _tag: 'Failed'; readonly exitCode: number }; export const Build = Data.taggedEnum<Build>();",
      errors: [
        {
          data: {
            alias: 'Build',
          },
          messageId: 'union',
        },
      ],
      name: 'a hand-written union alias given to Data.taggedEnum, reported once at the alias',
    },
    {
      code: "import { Data } from 'effect'; export const Build = Data.taggedEnum<{ readonly _tag: 'Running' } | { readonly _tag: 'Done' }>();",
      errors: [
        {
          messageId: 'argument',
        },
      ],
      name: 'a hand-written union written as the type argument',
    },
    {
      code: "import { Data as D } from 'effect'; type Running = { readonly _tag: 'Running' }; export const Build = D.taggedEnum<Running | D.TaggedEnum<{ readonly Done: {} }>>();",
      errors: [
        {
          messageId: 'argument',
        },
      ],
      name: 'a hand-written case reached through a local alias, beside a TaggedEnum, under an aliased import',
    },
    {
      code: "import * as Data from 'effect/Data'; export const Build = Data.taggedEnum<({ readonly _tag: 'Running' })>();",
      errors: [
        {
          messageId: 'argument',
        },
      ],
      name: 'a parenthesized case of the Data module imported on its own',
    },
    {
      code: "export type Outcome = { readonly _tag: 'Allowed' } | { readonly _tag: 'Denied'; readonly reason: string };",
      errors: [
        {
          data: {
            alias: 'Outcome',
          },
          messageId: 'union',
        },
      ],
      name: 'a hand-written union alias where Data.TaggedEnum fits, given to no constructor',
    },
  ],
  valid: [
    {
      code: "import { Data } from 'effect'; type Build = Data.TaggedEnum<{ readonly Done: { readonly [Key in never]: never }; readonly Failed: { readonly exitCode: number } }>; export const Build = Data.taggedEnum<Build>();",
      name: 'a Data.TaggedEnum, with a field-less case',
    },
    {
      code: "import { Data } from 'effect'; type Shown<Value> = Data.TaggedEnum<{ readonly Loaded: { readonly value: Value } }>; interface ShownDefinition extends Data.TaggedEnum.WithGenerics<1> { readonly taggedEnum: Shown<this['A']> } const SHOWN = Data.taggedEnum<ShownDefinition>();",
      name: 'a generic TaggedEnum through its WithGenerics definition',
    },
    {
      code: "import { Schema } from 'effect'; type Route = Extract<typeof Routes.Type, { readonly _tag: 'Home' | 'Library' }>;",
      name: 'an Extract of a schema union by its tag',
    },
    {
      code: "type Mixed = { readonly _tag: 'Open' } | { readonly kind: 'closed' }; type Single = { readonly _tag: 'Open' };",
      name: 'a union not every member of which is tagged, and a single tagged object type',
    },
    {
      code: "const taggedEnum = <A>() => ({}) as A; taggedEnum<{ readonly _tag: 'Open' }>();",
      name: 'a taggedEnum that is not the one of effect',
    },
  ],
});

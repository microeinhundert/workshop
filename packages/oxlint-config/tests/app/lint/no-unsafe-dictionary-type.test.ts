import { noUnsafeDictionaryType } from '#src/app/lint/no-unsafe-dictionary-type.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'unsafeDictionary',
};

ruleTester.run('studio/no-unsafe-dictionary-type', noUnsafeDictionaryType, {
  invalid: [
    {
      code: 'type A = Record<string, unknown>;',
      errors: [ERROR],
    },
    {
      code: 'type A = { [key: string]: any };',
      errors: [ERROR],
    },
    {
      code: 'type A = { [index: number]: Command; [key: string]: unknown | Command };',
      errors: 1,
    },
    {
      code: 'type A = { [K in PropertyKey]: object };',
      errors: [ERROR],
    },
    {
      code: 'type A = { [K in PropertyKey]: NonNullable<unknown> };',
      errors: [ERROR],
    },
    {
      code: 'type A = { [key: string]: NonNullable<unknown> };',
      errors: [ERROR],
    },
    {
      code: 'type A = Record<string, {}>;',
      errors: [ERROR],
    },
    {
      code: 'interface Escape {} type A = Record<string, Escape>;',
      errors: [ERROR],
    },
    {
      code: 'interface Escape { readonly __brand?: never } type A = Record<string, Escape>;',
      errors: [ERROR],
    },
    {
      code: 'type Escape = { readonly __brand?: never }; type A = Record<string, Escape>;',
      errors: [ERROR],
    },
    {
      code: 'type A = Record<string, { readonly __brand?: never }>;',
      errors: [ERROR],
    },
    {
      code: 'type A = Record<string, string | unknown>;',
      errors: [ERROR],
    },
    {
      code: 'interface Escape {} type A = Record<string, string | Escape>;',
      errors: [ERROR],
    },
    {
      code: 'type A = Record<string, unknown & {}>;',
      errors: [ERROR],
    },
    {
      code: 'interface Owner { readonly id: string } type A = Record<string, any & Owner>;',
      errors: [ERROR],
    },
    {
      code: 'type Escape = unknown; type A = Record<string, Escape>;',
      errors: [ERROR],
    },
    {
      code: 'type Dict = Record<string, unknown>;',
      errors: [ERROR],
    },
    {
      code: 'type A = Readonly<Partial<Required<(Record<string, unknown>)>>>;',
      errors: [ERROR],
    },
    {
      code: 'type A = { readonly [key: string]: unknown };',
      errors: [ERROR],
    },
    {
      code: 'type A = { readonly [K in string]: unknown };',
      errors: [ERROR],
    },
    {
      code: 'type Source = Record<string, unknown>; type A = Pick<Source, string>;',
      errors: 2,
    },
    {
      code: 'type Source = Record<string, unknown>; type A = Omit<Source, never>;',
      errors: 2,
    },
    {
      code: 'type Index<T> = Record<string, T>; type A = Index<unknown>;',
      errors: 1,
    },
    {
      code: 'interface A { [key: string]: unknown }',
      errors: [ERROR],
    },
    {
      code: 'type A = Readonly<Record<string, unknown>>;',
      errors: 1,
    },
    {
      code: 'type Payload = { readonly [key: string]: unknown };',
      errors: [
        {
          message:
            "This dictionary's unknown value type gives callers no concrete value contract. Use an owner/schema-derived value type (`{ readonly [Key in string]: V }` with a concrete `V`, such as `Schema.Json` for a decoded JSON payload); parse external payloads before insertion.",
        },
      ],
      name: 'the message names the preferred dictionary form',
    },
    {
      code: 'type A = Record<string, Readonly<unknown>>;',
      errors: [ERROR],
    },
    {
      code: 'type A = Record<string, Partial<unknown>>;',
      errors: [ERROR],
    },
    {
      code: 'type A = Record<string, Required<unknown>>;',
      errors: [ERROR],
    },
    {
      code: 'type Escape = Readonly<unknown>; type A = Record<string, Escape>;',
      errors: 1,
    },
    {
      code: 'type Wrapped<T> = Readonly<T>; type A = Record<string, Wrapped<unknown>>;',
      errors: 1,
    },
    {
      code: 'type A = Record<string, NonNullable<unknown>>;',
      errors: [ERROR],
    },
    {
      code: 'type Escape = NonNullable<unknown>; type A = Record<string, Escape>;',
      errors: 1,
    },
    {
      code: 'type Unsafe = Record<string, unknown>; const x: Unsafe = {}; const y: Unsafe = {};',
      errors: 1,
    },
    {
      code: 'type Unsafe = Record<string, unknown>; type AlsoUnsafe = Unsafe; const x: Unsafe = {};',
      errors: 2,
    },
    {
      code: 'type Index<T = unknown> = Record<string, T>; type A = Index;',
      errors: 1,
    },
    {
      code: 'type Index<T, U = T> = Record<string, U>; type A = Index<string, unknown>;',
      errors: 1,
    },
    {
      code: 'type Index<T, U = T> = Record<string, U>; type A = Index<unknown>;',
      errors: 1,
    },
    {
      code: 'type Value<T> = T; type Index<T, U = Value<T>> = Record<string, U>; type A = Index<unknown>;',
      errors: 1,
    },
    {
      code: 'type Marker<T> = { readonly __brand?: never }; type Index<T, U = Marker<T>> = Record<string, U>; type A = Index<Item>;',
      errors: 1,
    },
    {
      code: 'function outer() { type Identity<T> = T; type A = Record<string, Identity<unknown>>; }',
      errors: 1,
    },
    {
      code: 'function local() { type Record<K, V> = { key: K; value: V }; type A = Record<string, unknown>; } function global() { type A = Record<string, unknown>; }',
      errors: 1,
    },
    {
      code: "import { Record } from 'effect'; type A = Record.ReadonlyRecord<string, unknown>;",
      errors: [ERROR],
    },
    {
      code: "import type { Record as Rec } from 'effect'; type A = Rec.ReadonlyRecord<string, object>;",
      errors: [ERROR],
    },
    {
      code: "import * as Record from 'effect/Record'; type A = Record.ReadonlyRecord<string, any>;",
      errors: [ERROR],
    },
    {
      code: "import type { ReadonlyRecord } from 'effect/Record'; type A = ReadonlyRecord<string, unknown>;",
      errors: [ERROR],
    },
    {
      code: "import { type ReadonlyRecord as Dictionary } from 'effect/Record'; type A = Dictionary<string, any>;",
      errors: [ERROR],
    },
    {
      code: 'type A = globalThis.Record<string, unknown>;',
      errors: [ERROR],
    },
    {
      code: 'type Record<K, V> = { key: K; value: V }; type A = globalThis.Record<string, unknown>;',
      errors: 1,
    },
  ],
  valid: [
    'type A = { readonly [Key in string]: number };',
    'type A = { readonly [key: string]: number };',
    "import type { ReadonlyRecord } from 'effect/Record'; type A = ReadonlyRecord<string, Command>;",
    "import type { ReadonlyRecord } from './local'; type A = ReadonlyRecord<string, unknown>;",
    "import { Record } from 'effect'; type A = Record.ReadonlyRecord<string, Command>;",
    "import { Record } from './local'; type A = Record.ReadonlyRecord<string, unknown>;",
    'type A = Schema.Record<string, unknown>;',
    'type Commands = Record<string, Command>;',
    'type Metadata = Record<PropertyKey, JsonValue>;',
    'type PermissionLevels = Record<Permission, number>;',
    'type Indexed = { [key: string]: Command };',
    'type CompatibleIndexes = { [index: number]: Command; [key: string]: Command | OtherCommand };',
    'type Exhaustive = { [K in Permission]: number };',
    'type Allowed = Record<string, { payload: unknown }>;',
    'type AlsoAllowed = Record<string, Result<Data, unknown>>;',
    'type Index<T> = Record<string, T>; type EntityIndex<T extends Entity> = Record<string, T>;',
    'type Safe = Index<Command>; type Index<T> = Record<string, T>;',
    'type A = Map<string, unknown>; type B = ReadonlyMap<string, unknown>; type C = WeakMap<object, unknown>;',
    "import { Record } from './local'; type A = Record<string, unknown>;",
    'type Record<K, V> = { key: K; value: V }; type A = Record<string, unknown>;',
    'type Readonly<T> = { value: T }; type A = Record<string, Readonly<unknown>>;',
    'type NonNullable<T> = { value: T }; type A = Record<string, NonNullable<unknown>>;',
    'type Value<T> = T; type Index<T = Command, U = Value<T>> = Record<string, U>; type A = Index;',
    'interface Owner { readonly id: string } type A = Record<string, unknown & Owner>;',
    'interface Owner { readonly id: string } interface Child extends Owner {} type A = Record<string, Child>;',
    'interface Owner { readonly id: string } interface Child extends Owner { readonly __brand?: never } type A = Record<string, Child>;',
    'interface Escape {} interface Escape { readonly id: string } type A = Record<string, Escape>;',
    'interface Escape { readonly id: string } interface Escape {} type A = Record<string, Escape>;',
    'interface Owner { readonly id: string } type A = Record<string, object & Owner>;',
    'type Wrap<T> = { readonly wrapped: T }; type Inner<T, U> = { readonly value: T } & Wrap<U>; type Outer<T, U> = Record<string, Inner<T, U>>; declare function f<T, U>(): Outer<T, U>;',
    'type WithSchema<T extends Record<string, unknown>> = (schema: T) => void;',
    'function run<T extends Record<string, unknown>>(input: T): T { return input; }',
    'declare class Store<T extends Record<string, unknown>> { read(): T }',
    'type Deep<T extends Readonly<Record<string, unknown>>> = T;',
  ],
});

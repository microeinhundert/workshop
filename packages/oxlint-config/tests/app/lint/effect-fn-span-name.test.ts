import { effectFnSpanName } from '#src/app/lint/effect-fn-span-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a span name that does not name its function.
 */
const SPAN_ERROR = {
  messageId: 'spanName',
};

/**
 * The diagnostic of an `Effect.fn` that takes its generator without a span name.
 */
const ANONYMOUS_ERROR = {
  messageId: 'anonymous',
};

/**
 * The diagnostic of a span name that is no string literal.
 */
const ASSEMBLED_ERROR = {
  messageId: 'assembled',
};

ruleTester.run('house/effect-fn-span-name', effectFnSpanName, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const program = Effect.fn(function* () {})();",
      errors: [ANONYMOUS_ERROR],
      name: 'a generator given without a span name and called at once, reported once',
    },
    {
      code: "import { Effect } from 'effect'; const setView = Effect.fn(`StageRemote.${name}`)(function* () {});",
      errors: [
        {
          message:
            "This span name is put together at run time, so nothing checks it against the function it names, and it drifts from it. Write it out as a string literal that ends in the function's name, `Effect.fn('Owner.name')`; what varies between calls is an attribute of the span (`Effect.annotateCurrentSpan`).",
        },
      ],
      name: 'a span name built by a template',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const call = (name) => Fx.fn('Remote.' + name)(function* () {});",
      errors: [ASSEMBLED_ERROR],
      name: 'a span name joined with +',
    },
    {
      code: "import { Effect } from 'effect'; const span = 'Records.readRecord'; const readRecord = Effect.fn(span)(function* () {});",
      errors: [ASSEMBLED_ERROR],
      name: 'a span name held in a constant, which the rule does not follow',
    },
    {
      code: "import { Effect } from 'effect'; const readRecord = Effect.fn(function* () {});",
      errors: [ANONYMOUS_ERROR],
      name: 'an anonymous Effect.fn bound to a constant',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const readRecord = Fx.fn(function* () {}, Fx.orDie);",
      errors: [ANONYMOUS_ERROR],
      name: 'an anonymous Effect.fn of an aliased import, with a combinator',
    },
    {
      code: "import { Effect } from 'effect'; const handlers = Array.map(tools, () => Effect.fn(function* (input) { return input; }));",
      errors: [ANONYMOUS_ERROR],
      name: 'an anonymous Effect.fn bound to nothing',
    },
    {
      code: "import { Effect } from 'effect'; class Images { readonly download = Effect.fn({ self: this }, function* () {}); }",
      errors: [ANONYMOUS_ERROR],
      name: 'an anonymous Effect.fn given its options before the generator',
    },
    {
      code: "import { Effect } from 'effect'; function* read() {} const readRecord = Effect.fn(read);",
      errors: [ANONYMOUS_ERROR],
      name: 'an anonymous Effect.fn given a generator function declared by name',
    },
    {
      code: "import { Effect } from 'effect'; const read = function* () {}; const readRecord = Effect.fn(read);",
      errors: [ANONYMOUS_ERROR],
      name: 'an anonymous Effect.fn given a generator bound to a constant',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const writeRecord = Fx.fn('UserStorage.write')(function* () {});",
      errors: [
        {
          data: {
            name: 'writeRecord',
            span: 'UserStorage.write',
          },
          messageId: 'spanName',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: "const writeRecord = Effect.fn('UserStorage.write')(function* () {});",
      errors: [
        {
          data: {
            name: 'writeRecord',
            span: 'UserStorage.write',
          },
          messageId: 'spanName',
        },
      ],
    },
    {
      code: "const loadComponent = Effect.fn('load')(function* () {});",
      errors: [
        {
          data: {
            name: 'loadComponent',
            span: 'load',
          },
          messageId: 'spanName',
        },
      ],
    },
    {
      code: "const bus = { publish: Effect.fn('DomainEvents.send')(function* () {}) };",
      errors: [
        {
          data: {
            name: 'publish',
            span: 'DomainEvents.send',
          },
          messageId: 'spanName',
        },
      ],
    },
    {
      code: "class Images { readonly download = Effect.fn('Images.fetch')({ self: this }, function* () {}); }",
      errors: [
        {
          data: {
            name: 'download',
            span: 'Images.fetch',
          },
          messageId: 'spanName',
        },
      ],
    },
    {
      code: "let publish; publish = Effect.fn('DomainEvents.send')(function* () {});",
      errors: [SPAN_ERROR],
      name: 'a variable assignment',
    },
    {
      code: "class Bus { constructor() { this.publish = Effect.fn('DomainEvents.send')(function* () {}); } }",
      errors: [SPAN_ERROR],
      name: 'a member assignment',
    },
    {
      code: "const bus = { 'publish': Effect.fn('DomainEvents.send')(function* () {}) };",
      errors: [SPAN_ERROR],
      name: 'a string-literal key',
    },
    {
      code: "class Images { readonly #download = Effect.fn('Images.fetch')(function* () {}); }",
      errors: [SPAN_ERROR],
      name: 'a private field',
    },
  ],
  valid: [
    "class Bus { constructor() { this.publish = Effect.fn('DomainEvents.publish')(function* () {}); } }",
    "const bus = { 'publish': Effect.fn('DomainEvents.publish')(function* () {}) };",
    "class Images { readonly #download = Effect.fn('Images.download')(function* () {}); }",
    "const bus = { [name]: Effect.fn('DomainEvents.publish')(function* () {}) };",
    "const writeRecord = Effect.fn('UserStorage.writeRecord')(function* () {});",
    "const effectFunction = Effect.fn('effectFunction')(function* () {});",
    "const bus = { publish: Effect.fn('DomainEvents.publish')(function* () {}) };",
    "class Images { readonly download = Effect.fn('Images.download')({ self: this }, function* () {}); }",
    'const readRecord = Effect.fnUntraced(function* () {});',
    "import { Effect } from 'effect'; const readRecord = Effect.fnUntraced(function* () {}, Effect.orDie);",
    "import { Effect } from 'effect'; const readRecord = Effect.fn('Records.readRecord')(function* () {});",
    "import { Effect } from 'effect'; const readRecord = Effect.fn(read);",
    "import { Effect } from 'effect'; const read = () => Effect.void; const program = Effect.fn(read)();",
    "import { Effect } from 'effect'; const program = Effect.fn(() => Effect.void)();",
    "import { Effect } from 'effect'; const readRecord = Effect.fn(`Records.readRecord`)(function* () {});",
    "import { Effect } from 'effect'; class Images { readonly download = Effect.fn('Images.download')({ self: this }, function* () {}); }",
    "import { Effect } from 'effect'; const read = () => Effect.void; const readRecord = Effect.fn(read);",
    "const handlers = Array.map(tools, (tool) => { return Effect.fn('Tools.call')(function* () {}); });",
  ],
});

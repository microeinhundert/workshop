import { Array, Effect, HashSet, Match, Option, pipe, Schema } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import type { IdentifierNode } from '../../shared/lib/node-types.ts';
import { globalReferences, isReferenceTo } from '../../shared/lib/references.ts';
import { ruleOptions } from '../../shared/lib/rule-options.ts';
import { outermostTypedWrapper } from '../../shared/lib/typed-wrappers.ts';

/**
 * The rule options: the globals that may be read through `globalThis`, such as `process`.
 */
const readOptions = ruleOptions(
  Schema.Struct({
    allow: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
  }),
);

/**
 * The exports of Effect's modules that are the global of the module's own name, which importing the module shadows.
 */
const EFFECT_CONSTRUCTORS = HashSet.make('Array.Array', 'BigInt.BigInt', 'Boolean.Boolean', 'Number.Number', 'RegExp.RegExp', 'String.String');

/**
 * Whether an identifier reads the global object: a reference that no binding of the file declares, rather than the name
 * of a member or of a key.
 */
const readsGlobalObject = ({ sourceCode }: Context, identifier: IdentifierNode): boolean => {
  if (identifier.name !== 'globalThis' || !isReferenceTo(globalReferences(sourceCode), identifier, ['globalThis'])) {
    return false;
  }

  return Array.some(sourceCode.getScope(identifier).references, (reference) => {
    return reference.identifier === identifier;
  });
};

/**
 * A global as a file names it through the global object: its name, and the member or the qualified type name that does.
 */
interface NamedGlobal {
  readonly name: string;
  readonly node: ESTree.Node;
}

/**
 * The global read from the global object: the member of `globalThis.String` and `globalThis['String']`, and the name
 * below it of the type `globalThis.RegExp`; none where the file takes the object whole or computes the name.
 */
const namedGlobal = (identifier: IdentifierNode): Option.Option<NamedGlobal> => {
  const owner = outermostTypedWrapper(identifier);

  return pipe(
    Option.fromNullishOr(owner.parent),
    Option.flatMap((parent) => {
      const name = Match.value(parent).pipe(
        Match.withReturnType<Option.Option<string>>(),
        Match.discriminator('type')('MemberExpression', (member) => {
          return Option.filter(memberName(member), () => {
            return member.object === owner;
          });
        }),
        Match.discriminator('type')('TSQualifiedName', ({ right }) => {
          return Option.some(right.name);
        }),
        Match.orElse(Option.none<string>),
      );

      return Option.map(name, (global) => {
        return {
          name: global,
          node: parent,
        };
      });
    }),
  );
};

/**
 * Reports a global read through `globalThis`, which hides it from the rules that restrict a global by its name, unless
 * the options allow it, and `globalThis` taken as a whole, of which no reader can tell the globals it stands for. A
 * constructor whose module of Effect shadows it (`String`, `Number`, `Array`, `RegExp`, `BigInt`, `Boolean`) is an
 * export of that module (`String.String(cause)`, `Number.Number.parseInt(digits, 16)`), and any other global has its
 * own name (`Math.ceil`), so `globalThis` is left to the few that have neither, each with its reason in the `allow`
 * option.
 */
export const noGlobalThis = defineRule({
  create: (context) => {
    const allowed = readOptions(context.options[0]).allow;

    return {
      Identifier: (identifier) => {
        if (!readsGlobalObject(context, identifier)) {
          return;
        }

        const named = namedGlobal(identifier);

        if (Option.isNone(named)) {
          context.report({
            messageId: 'globalObject',
            node: identifier,
          });

          return;
        }

        const { name, node } = named.value;

        if (Array.contains(allowed, name)) {
          return;
        }

        context.report({
          data: {
            name,
          },
          messageId: HashSet.has(EFFECT_CONSTRUCTORS, `${name}.${name}`) ? 'effectConstructor' : 'namedGlobal',
          node,
        });
      },
    };
  },
  meta: {
    defaultOptions: [
      {
        allow: [],
      },
    ],
    docs: {
      description: 'Disallow reading a global through `globalThis` unless the options allow it.',
    },
    messages: {
      effectConstructor:
        "Effect's `{{name}}` module exports the global constructor: write `{{name}}.{{name}}`, also for its statics, where the module imports `{{name}}` of `effect`, and `{{name}}` alone where it does not. As a type, `{{name}}` alone names the global beside that import too.",
      globalObject: 'Name the one global the code reads instead of taking the whole global object (`globalThis`), which hides from a reader and from the lint which global that is.',
      namedGlobal: 'Write `{{name}}` without `globalThis`, or what `effect` has in its place. Where neither is possible, allow the global in the `allow` option of the lint configuration, with the reason.',
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          allow: {
            items: {
              type: 'string',
            },
            type: 'array',
          },
        },
        type: 'object',
      },
    ],
    type: 'suggestion',
  },
});

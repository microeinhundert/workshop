import { Array, HashSet, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import type { IdentifierNode } from '../../shared/lib/node-types.ts';
import { globalReferences, isReferenceTo } from '../../shared/lib/references.ts';
import { outermostTypedWrapper } from '../../shared/lib/typed-wrappers.ts';
import { EFFECT_CONSTRUCTORS } from '../../shared/model/effect-constructors.ts';

/**
 * The globals a text reads through `globalThis`, as the text of a program does. One that it
 * sets is left out: a module makes a global of its own by that name alone.
 */
const GLOBALS_IN_TEXT = /(?<![\w$.])globalThis\.([A-Za-z_$][\w$]*)(?![\w$]|\s*=(?!=))/gu;

/**
 * Whether an identifier reads the global object: a reference that no binding
 * of the file declares, rather than the name of a member or of a key.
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
 * The names of the globals a text reads through `globalThis`, each once.
 */
const globalsInText = (text: string): readonly string[] => {
  return pipe(
    Array.fromIterable(String.matchAll(text, GLOBALS_IN_TEXT)),
    Array.map((found) => {
      return Array.get(found, 1);
    }),
    Array.getSomes,
    Array.dedupe,
  );
};

/**
 * Reports an identifier that reads the global object, by the global it names or for taking the object whole.
 */
const reportIdentifier = (context: Context, identifier: IdentifierNode): void => {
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

  context.report({
    data: {
      name,
    },
    messageId: HashSet.has(EFFECT_CONSTRUCTORS, name) ? 'effectConstructor' : 'namedGlobal',
    node,
  });
};

/**
 * Reports each global a text reads through `globalThis`.
 */
const reportText = (context: Context, node: ESTree.Node, text: string): void => {
  Array.forEach(globalsInText(text), (name) => {
    context.report({
      data: {
        name,
      },
      messageId: 'namedGlobal',
      node,
    });
  });
};

/**
 * Reports a global read through `globalThis`, which hides it from the rules that restrict a global by
 * its name, and `globalThis` taken as a whole, of which no reader can tell the globals it stands for.
 * A constructor whose module of Effect shadows it (`String`, `Number`, `Array`, `RegExp`, `BigInt`,
 * `Boolean`) is an export of that module (`String.String(cause)`, `Number.Number.parseInt(digits, 16)`),
 * and any other global has its own name (`Math.ceil`, `process.platform`). The text of a program, as a
 * test writes one to run it, is held to the same, though no import of its own shadows a name there.
 */
export const noGlobalThis = defineRule({
  create: (context) => {
    return {
      Identifier: (identifier) => {
        reportIdentifier(context, identifier);
      },
      Literal: (node) => {
        if (Predicate.isString(node.value)) {
          reportText(context, node, node.value);
        }
      },
      TemplateElement: (node) => {
        reportText(context, node, node.value.raw);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow reading a global through `globalThis`.',
    },
    messages: {
      effectConstructor:
        "Effect's `{{name}}` module exports the global constructor: write `{{name}}.{{name}}`, also for its statics, where the module imports `{{name}}` of `effect`, and `{{name}}` alone where it does not. As a type, `{{name}}` alone names the global beside that import too.",
      globalObject: 'Name the one global the code reads instead of taking the whole global object (`globalThis`), which hides from a reader and from the lint which global that is.',
      namedGlobal: 'Write `{{name}}` without `globalThis`, or what `effect` has in its place.',
    },
    type: 'suggestion',
  },
});

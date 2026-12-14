import { Array, Function, HashMap, HashSet, Match, Option, pipe, RegExp, String } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from './identifier-named.ts';
import { bindsTypeParameter } from './lexical-type-parameters.ts';
import { isReferenceTo, packageReferences, typeReferences } from './references.ts';
import { createTypeAliasEnvironment, hasVisibleTypeBinding } from './type-alias-resolution.ts';
import { typeArgument } from './type-references.ts';

/**
 * What a wrapper type is, by the message that reports it: `ReadonlyArray<T>` and `Array<T>` (`arrayWrapper`),
 * `Array.NonEmptyReadonlyArray<T>` (`nonEmptyWrapper`), `Readonly<T>` (`readonlyWrapper`), and `Record<K, V>` or
 * Effect's `Record.ReadonlyRecord<K, V>` (`recordWrapper`).
 */
type WrapperKind = 'arrayWrapper' | 'nonEmptyWrapper' | 'readonlyWrapper' | 'recordWrapper';

/**
 * Type positions whose operand binds tighter than a `readonly` prefix.
 * A sequence type written in one of them is parenthesized: `(readonly T[])[]`, `(readonly T[])[number]`.
 */
export const TIGHT_PARENTS = HashSet.make('TSArrayType', 'TSIndexedAccessType');

/**
 * Element types that need parentheses before `[]`: `readonly (A | B)[]`, `readonly (() => void)[]`.
 */
const PARENTHESIZED_ELEMENTS = HashSet.make('TSConditionalType', 'TSConstructorType', 'TSFunctionType', 'TSInferType', 'TSIntersectionType', 'TSTypeOperator', 'TSUnionType');

/**
 * Key types an index signature takes: `{ readonly [key: string]: V }`. Any other key type is a mapped type.
 */
const INDEX_KEY_TYPES = HashSet.make('TSNumberKeyword', 'TSStringKeyword', 'TSSymbolKeyword');

/**
 * The names the key of the mapped type that replaces a record can take, in order of preference: the first that no
 * type in the record reads and no enclosing type parameter or mapped key already binds.
 */
const MAPPED_KEY_NAMES = ['Key', 'Property', 'Member'];

/**
 * Effect modules named like a global type (`import { Array, Record } from 'effect'`): they bind a namespace, so the
 * global type of that name is still the one a type position reads.
 */
const EFFECT_NAMESPACES = HashSet.make('Array', 'Record');

/**
 * The global wrapper types, by name.
 */
const GLOBAL_WRAPPERS = HashMap.make<readonly (readonly [string, WrapperKind])[]>(['Array', 'arrayWrapper'], ['ReadonlyArray', 'arrayWrapper'], ['Readonly', 'readonlyWrapper'], ['Record', 'recordWrapper']);

/**
 * The global object, through which a type can name a global type (`globalThis.Array<T>`).
 */
const GLOBAL_THIS = 'globalThis';

/**
 * Whether a type name is a global type whose name an import of the Effect module of that name (`Array`, `Record`) takes
 * in the value namespace only.
 */
const isEffectNamespace = (context: Context, typeName: ESTree.Node, name: string): boolean => {
  return HashSet.has(EFFECT_NAMESPACES, name) && isReferenceTo(typeReferences(packageReferences(context.sourceCode, 'effect')), typeName, [name]);
};

/**
 * The global type a type name refers to: a plain name no local declaration shadows (`Array`), or a member of
 * `globalThis` (`globalThis.Array`).
 */
export const globalTypeName = (context: Context, typeName: ESTree.Node): Option.Option<string> => {
  return Match.value(typeName).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

      return Option.liftPredicate(name, (global) => {
        return !hasVisibleTypeBinding(global, typeName, environment) || isEffectNamespace(context, typeName, global);
      });
    }),
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return Option.liftPredicate(right.name, () => {
        return isIdentifierNamed(left, GLOBAL_THIS);
      });
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * The kind of wrapper a type reference names: a global (`Readonly`, `Record`, `ReadonlyArray`, `Array`, also through
 * `globalThis`) that no local declaration shadows, or Effect's `Record.ReadonlyRecord` and
 * `Array.NonEmptyReadonlyArray` under any import name.
 */
export const wrapperKind = (context: Context, node: ESTree.TSTypeReference): Option.Option<WrapperKind> => {
  const references = typeReferences(packageReferences(context.sourceCode, 'effect'));

  if (isReferenceTo(references, node.typeName, ['Record.ReadonlyRecord'])) {
    return Option.some('recordWrapper');
  }

  if (isReferenceTo(references, node.typeName, ['Array.NonEmptyReadonlyArray'])) {
    return Option.some('nonEmptyWrapper');
  }

  return Option.flatMap(globalTypeName(context, node.typeName), (name) => {
    return HashMap.get(GLOBAL_WRAPPERS, name);
  });
};

/**
 * The type inside parentheses.
 */
const unparenthesize = (type: ESTree.TSType): ESTree.TSType => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSParenthesizedType', ({ typeAnnotation }) => {
      return unparenthesize(typeAnnotation);
    }),
    Match.orElse((other) => {
      return other;
    }),
  );
};

/**
 * The source of an element type, parenthesized where `[]` after it would bind to part of it.
 */
const elementText = (context: Context, type: ESTree.TSType): string => {
  const text = context.sourceCode.getText(type);

  if (HashSet.has(PARENTHESIZED_ELEMENTS, type.type)) {
    return `(${text})`;
  }

  return text;
};

/**
 * Parenthesizes a sequence type written in place of `node`, where the position binds tighter than a `readonly` prefix.
 */
const inPosition = (node: ESTree.Node, text: string): string => {
  const tight = Option.exists(Option.fromNullishOr(node.parent), ({ type }) => {
    return HashSet.has(TIGHT_PARENTS, type);
  });

  if (tight) {
    return `(${text})`;
  }

  return text;
};

/**
 * Whether a key type is `keyof T`, which a mapped type copies the optional and readonly modifiers of `T` through, so
 * that the table would stop being exhaustive.
 */
const isKeyofOperator = (key: ESTree.TSType): boolean => {
  const unwrapped = unparenthesize(key);

  return unwrapped.type === 'TSTypeOperator' && unwrapped.operator === 'keyof';
};

/**
 * The index signature or mapped type that replaces a record reference; none when the reference lacks its key or value,
 * or when every name for the mapped key is taken.
 */
const recordText = (context: Context, node: ESTree.TSTypeReference): Option.Option<string> => {
  return Option.flatMap(Option.all([typeArgument(node, 0), typeArgument(node, 1)]), ([key, value]) => {
    if (isKeyofOperator(key)) {
      return Option.none();
    }

    const keyText = context.sourceCode.getText(key);
    const valueText = context.sourceCode.getText(value);

    if (HashSet.has(INDEX_KEY_TYPES, unparenthesize(key).type)) {
      return Option.some(`{ readonly [key: ${keyText}]: ${valueText} }`);
    }

    return Option.map(
      Array.findFirst(MAPPED_KEY_NAMES, (name) => {
        const reads = new RegExp.RegExp(`\\b${RegExp.escape(name)}\\b`, 'u');

        const isRead = Array.some([keyText, valueText], (text) => {
          return reads.test(text);
        });

        return !isRead && !bindsTypeParameter(name, node, context.sourceCode.visitorKeys);
      }),
      (name) => {
        return `{ readonly [${name} in ${keyText}]: ${valueText} }`;
      },
    );
  });
};

/**
 * Whether a member of an object type literal can carry `readonly` and lacks it.
 */
const lacksReadonly = (member: ESTree.TSSignature): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('TSIndexSignature', 'TSPropertySignature', (signature) => {
      return !signature.readonly;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The source of an object type literal with `readonly` on every member that lacks it.
 */
const readonlyLiteralText = (context: Context, literal: ESTree.TSTypeLiteral): string => {
  const offsets = pipe(
    literal.members,
    Array.flatMap((member) => {
      return pipe(
        Option.liftPredicate(member, lacksReadonly),
        Option.map(({ range }) => {
          return range[0] - literal.range[0];
        }),
        Option.toArray,
      );
    }),
    Array.reverse,
  );

  return Array.reduce(offsets, context.sourceCode.getText(literal), (text, offset) => {
    return `${pipe(text, String.slice(0, offset))}readonly ${pipe(text, String.slice(offset))}`;
  });
};

/**
 * Whether a statement declares an interface, or a type alias of an object type literal, of this name: the declarations
 * the rule makes `readonly` itself. An imported name, a class or an alias of another type is not one.
 */
const declaresType = (statement: ESTree.Node, name: string): boolean => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ExportNamedDeclaration', ({ declaration }) => {
      return Option.exists(Option.fromNullishOr(declaration), (inner) => {
        return declaresType(inner, name);
      });
    }),
    Match.discriminator('type')('TSInterfaceDeclaration', ({ id }) => {
      return id.name === name;
    }),
    Match.discriminator('type')('TSTypeAliasDeclaration', ({ id, typeAnnotation }) => {
      return id.name === name && typeAnnotation.type === 'TSTypeLiteral';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type reference names an interface or object type alias declared at the top level of this file, which the
 * rule makes `readonly` itself.
 */
const isDeclaredHere = (context: Context, reference: ESTree.TSTypeReference): boolean => {
  const { typeName } = reference;

  if (typeName.type !== 'Identifier' || bindsTypeParameter(typeName.name, reference, context.sourceCode.visitorKeys)) {
    return false;
  }

  return Array.some(context.sourceCode.ast.body, (statement) => {
    return declaresType(statement, typeName.name);
  });
};

/**
 * The source that replaces `Readonly<…>` around its argument, when that is safe: an object type literal gains its
 * `readonly` members, a record becomes its index signature or mapped type, and the name of an interface or type alias
 * declared in this file stands for itself, since the rule makes its members `readonly`.
 * None for any other argument (a type parameter, another package's type, a mapped type), whose members the rule cannot
 * see.
 */
const readonlyArgumentText = (context: Context, node: ESTree.TSTypeReference): Option.Option<string> => {
  return Option.flatMap(typeArgument(node, 0), (argument) => {
    return Match.value(unparenthesize(argument)).pipe(
      Match.discriminator('type')('TSTypeLiteral', (literal) => {
        return Option.some(readonlyLiteralText(context, literal));
      }),
      Match.discriminator('type')('TSTypeReference', (reference) => {
        if (Option.contains(wrapperKind(context, reference), 'recordWrapper')) {
          return recordText(context, reference);
        }

        return Option.liftPredicate(context.sourceCode.getText(reference), () => {
          return isDeclaredHere(context, reference);
        });
      }),
      Match.orElse(Option.none<string>),
    );
  });
};

/**
 * Whether a type reference is the argument of `Readonly<…>`, whose own report replaces it together with the wrapper.
 */
const isReadonlyArgument = (context: Context, node: ESTree.TSTypeReference): boolean => {
  const { parent } = node;
  const owner = parent?.parent;

  if (parent?.type !== 'TSTypeParameterInstantiation' || owner?.type !== 'TSTypeReference') {
    return false;
  }

  return parent.params[0] === node && Option.contains(wrapperKind(context, owner), 'readonlyWrapper');
};

/**
 * The source that replaces a wrapper reference with the `readonly` modifier; none when the fix is not safe.
 */
const wrapperReplacement = (context: Context, node: ESTree.TSTypeReference, kind: WrapperKind): Option.Option<string> => {
  return Match.value(kind).pipe(
    Match.when('arrayWrapper', () => {
      return Option.map(typeArgument(node, 0), (element) => {
        return inPosition(node, `readonly ${elementText(context, element)}[]`);
      });
    }),
    Match.when('nonEmptyWrapper', () => {
      return Option.map(typeArgument(node, 0), (element) => {
        return inPosition(node, `readonly [${context.sourceCode.getText(element)}, ...${elementText(context, element)}[]]`);
      });
    }),
    Match.when('readonlyWrapper', () => {
      return readonlyArgumentText(context, node);
    }),
    Match.when('recordWrapper', () => {
      return recordText(context, node);
    }),
    Match.exhaustive,
  );
};

/**
 * Whether a type reference is `Readonly<Record<K, V>>` (or `Readonly<Record.ReadonlyRecord<K, V>>`), a record wrapped
 * twice.
 */
const isReadonlyRecord = (context: Context, node: ESTree.TSTypeReference): boolean => {
  return Option.exists(typeArgument(node, 0), (argument) => {
    const unwrapped = unparenthesize(argument);

    return unwrapped.type === 'TSTypeReference' && Option.contains(wrapperKind(context, unwrapped), 'recordWrapper');
  });
};

/**
 * The message that reports a `Readonly<…>`: `readonlyGeneric` where it cannot be replaced, `readonlyRecordWrapper`
 * for a record, which names the dictionary form, and `readonlyWrapper` otherwise.
 */
const readonlyMessageId = (context: Context, node: ESTree.TSTypeReference) => {
  if (Option.isNone(readonlyArgumentText(context, node))) {
    return 'readonlyGeneric';
  }

  if (isReadonlyRecord(context, node)) {
    return 'readonlyRecordWrapper';
  }

  return 'readonlyWrapper';
};

/**
 * The message that reports a wrapper of this kind.
 */
const wrapperMessageId = (context: Context, node: ESTree.TSTypeReference, kind: WrapperKind) => {
  return Match.value(kind).pipe(
    Match.when('readonlyWrapper', () => {
      return readonlyMessageId(context, node);
    }),
    Match.whenOr('arrayWrapper', 'nonEmptyWrapper', 'recordWrapper', (other) => {
      return other;
    }),
    Match.exhaustive,
  );
};

/**
 * Reports a wrapper that stands in for the `readonly` modifier, and replaces it when that is safe: `readonlyGeneric`
 * reports a `Readonly<T>` it cannot replace.
 */
export const reportReadonlyWrapper = (context: Context, node: ESTree.TSTypeReference, kind: WrapperKind) => {
  if (kind === 'recordWrapper' && isReadonlyArgument(context, node)) {
    return;
  }

  const replacement = wrapperReplacement(context, node, kind);

  context.report({
    data: {
      wrapper: context.sourceCode.getText(node.typeName),
    },
    fix: (fixer) => {
      return Option.match(replacement, {
        onNone: Function.constNull,
        onSome: (text) => {
          return fixer.replaceText(node, text);
        },
      });
    },
    messageId: wrapperMessageId(context, node, kind),
    node,
  });
};

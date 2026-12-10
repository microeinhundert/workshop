import { Array, Function, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isAmbient } from '../../shared/lib/ambient-modules.ts';

/**
 * The key types a mapped dictionary can range over: the keyword types an index signature admits.
 */
const KEY_KEYWORDS = Array.make('TSNumberKeyword', 'TSStringKeyword', 'TSSymbolKeyword');

/**
 * The only member of an interface body, when it is an index signature with one key parameter.
 */
const soleIndexSignature = (body: ESTree.TSInterfaceBody): Option.Option<ESTree.TSIndexSignature> => {
  return pipe(
    Option.liftPredicate(body.body, Predicate.isTupleOf(1)),
    Option.map(Array.headNonEmpty),
    Option.filter((member): member is ESTree.TSIndexSignature => {
      return member.type === 'TSIndexSignature' && member.parameters.length === 1;
    }),
  );
};

/**
 * The mapped alias an interface of one index signature stands for, when its key is a keyword type.
 */
const mappedAlias = (context: Context, declaration: ESTree.TSInterfaceDeclaration, signature: ESTree.TSIndexSignature): Option.Option<string> => {
  const types = Option.all({
    key: Option.filter(Option.fromUndefinedOr(signature.parameters[0]?.typeAnnotation?.typeAnnotation), (type) => {
      return Array.contains(KEY_KEYWORDS, type.type);
    }),
    value: Option.fromUndefinedOr(signature.typeAnnotation?.typeAnnotation),
  });

  if (Option.isNone(types)) {
    return Option.none();
  }

  const { key, value } = types.value;
  const { sourceCode } = context;

  const parameters = Option.match(Option.fromNullishOr(declaration.typeParameters), {
    onNone: Function.constant(''),
    onSome: (found) => {
      return sourceCode.getText(found);
    },
  });

  const modifier = signature.readonly ? 'readonly ' : '';

  return Option.some(`type ${declaration.id.name}${parameters} = {\n  ${modifier}[Key in ${sourceCode.getText(key)}]: ${sourceCode.getText(value)};\n};`);
};

/**
 * Reports an interface whose only member is an index signature, which Effect's keyed `Record` functions (`get`, `has`,
 * `keys`, `set`, `remove`, `pop`, `modify`, `replace`, `findFirst`) reject: they constrain the key to
 * `string | symbol`, and an interface has no `symbol` index signature (`Record.keys` and `Record.get` fail with "Index
 * signature for type 'symbol' is missing"), where a type alias of the same index signature, written as a type literal
 * or as a mapped type, is accepted. The functions that constrain the key to `string` (`map`, `values`, `collect`,
 * `filter`, `reduce`) accept either form; `tests/app/lint/dictionary-type-alias.types.test.ts` pins both claims against
 * Effect upgrades. The fix writes the mapped alias, the form `typescript/consistent-type-definitions` leaves alone. An
 * interface inside an ambient declaration (`declare global`, `declare module`, `declare namespace`) merges with the one
 * it augments, so it stays an interface and is not reported.
 */
export const dictionaryTypeAlias = defineRule({
  create: (context) => {
    return {
      TSInterfaceDeclaration: (declaration) => {
        if (isAmbient(declaration)) {
          return;
        }

        const signature = Option.filter(soleIndexSignature(declaration.body), () => {
          return (declaration.extends?.length ?? 0) === 0;
        });

        const alias = Option.flatMap(signature, (found) => {
          return mappedAlias(context, declaration, found);
        });

        if (Option.isNone(alias)) {
          return;
        }

        context.report({
          fix: (fixer) => {
            return fixer.replaceText(declaration, alias.value);
          },
          messageId: 'dictionaryAlias',
          node: declaration,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a named dictionary type to be a mapped type alias, not an interface with an index signature.',
    },
    fixable: 'code',
    messages: {
      dictionaryAlias:
        "Effect's keyed `Record` functions (`get`, `has`, `keys`, `set`, `remove`, `pop`, `modify`, `replace`, `findFirst`) constrain the key to `string | symbol`, which an interface with an index signature does not satisfy (`Index signature for type 'symbol' is missing`). Write the dictionary as a type alias, the one dictionary shape `house/readonly-types` also accepts: `type Name<V> = { readonly [Key in string]: V }`.",
    },
    type: 'suggestion',
  },
});

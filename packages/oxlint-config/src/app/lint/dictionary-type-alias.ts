import { Array, Function, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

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
 * Reports an interface whose only member is an index signature, which Effect's `Record` functions reject: they infer
 * the key type from the record, and an interface with an index signature makes it `string | symbol`. The fix writes the
 * mapped alias, the form `typescript/consistent-type-definitions` leaves alone.
 */
export const dictionaryTypeAlias = defineRule({
  create: (context) => {
    return {
      TSInterfaceDeclaration: (declaration) => {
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
      dictionaryAlias: 'An interface with an index signature makes the key of Effect `Record` functions `string | symbol`. Write the dictionary as `type Name = { readonly [Key in string]: V }`.',
    },
    type: 'suggestion',
  },
});

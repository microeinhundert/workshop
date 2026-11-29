import { Array, Function, HashMap, Match, Option, pipe, String, Tuple } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { builderFunctions, type ViewFunction } from '../../shared/lib/component-files.ts';
import { parameterBindingName, parameterTypeAnnotation } from '../../shared/lib/function-parameters.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';

/**
 * The name of a view function's one parameter after the builders `h`.
 */
const OPTIONS = 'options';

/**
 * The suffix of the name of an interface of a view function's options.
 */
const OPTIONS_SUFFIX = 'Options';

/**
 * The members an options interface holds besides content, after the Effect UI kit (`Button`, `Input`): the data the
 * view shows, the element it builds on, the key, the messages it sends and the parts of a headless kit component it
 * draws with.
 */
const OPTION_MEMBER = /^(?:element|key|onEmit|on[A-Z]\w*|parts|props)$/u;

/**
 * The namespace of Effect UI's view types (`View.Children`, `View.Child`, `View.Content`).
 */
const VIEW_NAMESPACE = 'View';

/**
 * The name of the interface a type refers to, when it refers to one by a plain name.
 */
const referencedInterfaceName = (type: ESTree.TSType): Option.Option<string> => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return Match.value(reference.typeName).pipe(
        Match.discriminator('type')('Identifier', (name) => {
          return Option.some(name.name);
        }),
        Match.orElse(() => {
          return Option.none();
        }),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a type name refers to a view: a type parameter of the interface (`Content`) or one of Effect UI's view
 * types (`View.Children`).
 */
const isContentName = (name: ESTree.TSTypeName, parameters: readonly string[]): boolean => {
  return Match.value(name).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Array.contains(parameters, identifier.name);
    }),
    Match.discriminator('type')('TSQualifiedName', (qualified) => {
      return isIdentifierNamed(qualified.left, VIEW_NAMESPACE);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type names a view: a type parameter of the interface (`Content`), one of Effect UI's view types
 * (`View.Children`), or a function that returns one (`(stack: …) => Content`).
 */
const isContentType = (type: ESTree.TSType, parameters: readonly string[]): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return isContentName(reference.typeName, parameters);
    }),
    Match.discriminator('type')('TSFunctionType', (fn) => {
      return isContentType(fn.returnType.typeAnnotation, parameters);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The names of an interface's type parameters.
 */
const typeParameterNames = (declaration: ESTree.TSInterfaceDeclaration): readonly string[] => {
  return pipe(
    Option.fromNullishOr(declaration.typeParameters),
    Option.map((list) => {
      return Array.map(list.params, (parameter) => {
        return parameter.name.name;
      });
    }),
    Option.getOrElse(Function.constant([])),
  );
};

/**
 * Whether a property key is a plain name.
 */
const isIdentifierKey = (key: ESTree.PropertyKey): key is ESTree.IdentifierName => {
  return key.type === 'Identifier';
};

/**
 * Whether a member of an options interface is an option the kit names or content.
 */
const isKitMember = (member: ESTree.TSPropertySignature, parameters: readonly string[]): boolean => {
  if (!isIdentifierKey(member.key)) {
    return true;
  }

  const isContent = pipe(
    Option.fromNullishOr(member.typeAnnotation),
    Option.exists((annotation) => {
      return isContentType(annotation.typeAnnotation, parameters);
    }),
  );

  return OPTION_MEMBER.test(member.key.name) || isContent;
};

/**
 * The members of an options interface that are neither an option the kit names nor content.
 */
const foreignMembers = (declaration: ESTree.TSInterfaceDeclaration): readonly ESTree.TSPropertySignature[] => {
  const parameters = typeParameterNames(declaration);

  return Array.filter(declaration.body.body, (member): member is ESTree.TSPropertySignature => {
    return member.type === 'TSPropertySignature' && !isKitMember(member, parameters);
  });
};

/**
 * The interface a module-level statement declares, looking through `export`.
 */
const declaredInterface = (statement: ESTree.Directive | ESTree.ModuleDeclaration | ESTree.Statement): readonly ESTree.TSInterfaceDeclaration[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('TSInterfaceDeclaration', (declaration) => {
      return [declaration];
    }),
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return Array.filter(Array.fromNullishOr(exported.declaration), (declaration): declaration is ESTree.TSInterfaceDeclaration => {
        return declaration.type === 'TSInterfaceDeclaration';
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The module-level interfaces of a program by name.
 */
const moduleInterfaces = (program: ESTree.Program): HashMap.HashMap<string, ESTree.TSInterfaceDeclaration> => {
  return pipe(
    program.body,
    Array.flatMap(declaredInterface),
    Array.map((declaration) => {
      return Tuple.make(declaration.id.name, declaration);
    }),
    HashMap.fromIterable,
  );
};

/**
 * Reports the members of a view function's options interface that are neither kit options nor content.
 */
const checkMembers = (context: Context, interfaces: HashMap.HashMap<string, ESTree.TSInterfaceDeclaration>, typeName: string) => {
  pipe(
    HashMap.get(interfaces, typeName),
    Option.toArray,
    Array.flatMap(foreignMembers),
    Array.forEach((member) => {
      context.report({
        data: {
          name: context.sourceCode.getText(member.key),
          type: typeName,
        },
        messageId: 'foreignMember',
        node: member,
      });
    }),
  );
};

/**
 * The name of the `…Options` interface a view function's second parameter is typed by, when it is named `options`.
 */
const optionsTypeName = (context: Context, parameter: ESTree.ParamPattern): Option.Option<string> => {
  return pipe(
    parameterTypeAnnotation(parameter),
    Option.flatMap((annotation) => {
      return referencedInterfaceName(annotation.typeAnnotation);
    }),
    Option.filter((typeName) => {
      return parameterBindingName(parameter, context.sourceCode) === OPTIONS && pipe(typeName, String.endsWith(OPTIONS_SUFFIX));
    }),
  );
};

/**
 * Reports each parameter a view function takes after its `options`.
 */
const checkPositional = (context: Context, view: ViewFunction) => {
  Array.forEach(Array.drop(view.fn.params, 2), (parameter) => {
    context.report({
      data: {
        name: view.binding.name,
      },
      messageId: 'positional',
      node: parameter,
    });
  });
};

/**
 * Reports a view function that takes anything but one `options` parameter, typed by an `…Options` interface, after `h`.
 */
const checkViewFunction = (context: Context, interfaces: HashMap.HashMap<string, ESTree.TSInterfaceDeclaration>, view: ViewFunction) => {
  pipe(
    view.fn.params,
    Array.drop(1),
    Array.take(1),
    Array.forEach((second) => {
      Option.match(optionsTypeName(context, second), {
        onNone: () => {
          context.report({
            data: {
              name: view.binding.name,
            },
            messageId: 'notOptions',
            node: second,
          });
        },
        onSome: (typeName) => {
          checkMembers(context, interfaces, typeName);
        },
      });
    }),
  );
  checkPositional(context, view);
};

/**
 * Requires a function that takes the builders `h` first to take its inputs the way the Effect UI kit's view functions
 * do (`Button(h, { element, props, onPress })`, `Input(h, { element, props, onUpdate })`): the builders `h`, then at
 * most one parameter named `options` and typed by an `…Options` interface. It holds for a view function and for a
 * helper that builds a list of children or anything else from `h` alike (`backOf(h, { props })` of `page-header.ts`),
 * since a caller reads both the same way. An options interface of the module holds only the kit's options
 * (`props` for the data the view shows, `element`, `key`, `onEmit` and the `on…` messages it sends, and `parts` for the
 * parts of a headless kit component) and content, typed as a view (a type parameter, `View.Children`, or a function
 * returning one).
 */
export const viewFunctionOptions = defineRule({
  create: (context) => {
    return {
      Program: (node) => {
        const interfaces = moduleInterfaces(node);

        Array.forEach(builderFunctions(node), (view) => {
          checkViewFunction(context, interfaces, view);
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require functions that take `h` first to take `(h, options)`, as the Effect UI kit does.',
    },
    messages: {
      foreignMember: '`{{name}}` of `{{type}}` is neither a kit option (`props`, `element`, `key`, `on…`, `parts`) nor content. Move it into the `props` the view shows.',
      notOptions: '`{{name}}` takes `options`, typed by an `…Options` interface, after `h`, as the Effect UI kit does: `(h, { props, on…, element })`.',
      positional: '`{{name}}` takes one `options` object after `h`, as the Effect UI kit does; move this parameter into it.',
    },
    type: 'suggestion',
  },
});

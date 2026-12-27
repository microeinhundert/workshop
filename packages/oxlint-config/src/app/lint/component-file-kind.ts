import { Array, Function, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { componentBindings } from '../../shared/lib/effect-ui/component-bindings.ts';
import { componentConstructions } from '../../shared/lib/effect-ui/component-constructions.ts';
import { CAPITAL_CASE } from '../../shared/lib/effect-ui/view-functions.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-name.ts';
import { isPartOfDirectory, moduleDirectories, modulePlace } from '../../shared/lib/module-place.ts';
import { declarators, topLevelClasses } from '../../shared/lib/top-level-declarations.ts';

/**
 * The kinds of module a stateful component's directory holds besides the component and its parts, by the suffix after
 * the directory's name: its schemas and message constructors, its pure Model transitions, the props it maps for its
 * children, its query entries, and the stand-ins of its placeholder.
 */
const KINDS: readonly string[] = ['commands', 'messages', 'props', 'queries', 'stand-in', 'state'];

/**
 * The kind of module that holds a component's schemas.
 */
const MESSAGES = 'messages';

/**
 * The namespaces whose constructors build a schema: Effect's `Schema` (`Schema.Struct`, `Schema.Literal`, …) and Effect
 * UI's `UiSchema` (`UiSchema.TaggedEnum`).
 */
const SCHEMA_NAMESPACES: readonly string[] = ['Schema', 'UiSchema'];

/**
 * The directories whose subdirectories are components: the `ui/` segment or adapter (a slice's, the shared layer's,
 * the app shell's and the UI kit's components) and the pages.
 */
const COMPONENT_HOMES: readonly string[] = ['pages', 'ui'];

/**
 * Whether a module sits in a component's directory: a directory below `ui/` or `pages/`.
 */
const isInComponentDirectory = (filename: string): boolean => {
  return pipe(
    moduleDirectories(filename),
    Array.dropRight(1),
    Array.some((directory) => {
      return Array.contains(COMPONENT_HOMES, directory);
    }),
  );
};

/**
 * The suffix after its directory's name of a module beside a component (`messages` of `group-page-messages.ts` in
 * `group-page/`), or none for the component itself and for a module of no component directory.
 */
const componentSuffix = (filename: string): Option.Option<string> => {
  const place = modulePlace(filename);

  return pipe(
    Option.some(place.stem),
    Option.filter(() => {
      return isInComponentDirectory(filename) && isPartOfDirectory(place);
    }),
    Option.map(String.slice(place.directory.length + 1)),
  );
};

/**
 * Reports each `Html.component` a module defines outside the module named for its directory.
 */
const checkDefinitions = (context: Context) => {
  Array.forEach(componentConstructions(context.sourceCode), (construction) => {
    context.report({
      messageId: 'misplacedComponent',
      node: construction,
    });
  });
};

/**
 * Reports each component or view function a kind module defines.
 */
const checkKind = (context: Context, kind: string) => {
  Array.forEach(componentBindings(context.sourceCode), (binding) => {
    context.report({
      data: {
        kind,
        name: binding.name,
      },
      messageId: 'viewInKind',
      node: binding,
    });
  });
};

/**
 * Reports a part module that draws no view.
 */
const checkPart = (context: Context, program: ESTree.Program) => {
  if (Array.isReadonlyArrayNonEmpty(componentBindings(context.sourceCode))) {
    return;
  }

  context.report({
    messageId: 'partWithoutView',
    node: program,
  });
};

/**
 * The member a chain of calls and member accesses starts from: `Schema.Struct` of `Schema.Struct({}).pipe(…)`.
 */
const chainRoot = (expression: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return chainRoot(call.callee);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Match.value(member.object).pipe(
        Match.when(
          {
            type: 'Identifier',
          },
          () => {
            return Option.some(member);
          },
        ),
        Match.orElse(chainRoot),
      );
    }),
    Match.orElse(Option.none<ESTree.MemberExpression>),
  );
};

/**
 * Whether a member reads from a schema namespace.
 */
const isOfSchemaNamespace = (member: ESTree.MemberExpression): boolean => {
  return Array.some(SCHEMA_NAMESPACES, (namespace) => {
    return isIdentifierNamed(member.object, namespace);
  });
};

/**
 * Whether a member's property is an identifier in CapitalCase.
 */
const isCapitalProperty = ({ property }: ESTree.MemberExpression): boolean => {
  return property.type === 'Identifier' && CAPITAL_CASE.test(property.name);
};

/**
 * Whether a member names a schema constructor: a CapitalCase member of `Schema` or `UiSchema`.
 */
const isSchemaConstructor = (member: ESTree.MemberExpression): boolean => {
  return isOfSchemaNamespace(member) && isCapitalProperty(member);
};

/**
 * Whether an expression is a chain that starts from a schema constructor.
 */
const isSchemaChain = (expression: ESTree.Node | null | undefined): boolean => {
  return pipe(Option.fromNullishOr(expression), Option.flatMap(chainRoot), Option.exists(isSchemaConstructor));
};

/**
 * The top-level definitions of a module that build a schema: the declarations whose value is a chain that starts from
 * a schema constructor, and the classes that extend one (`class Note extends Schema.Class<Note>('Note')({ … }) {}`,
 * `Schema.TaggedClass`).
 */
const schemaDefinitions = (program: ESTree.Program): readonly ESTree.Node[] => {
  const bound = Array.filter(Array.flatMap(program.body, declarators), (declarator) => {
    return isSchemaChain(declarator.init);
  });

  const extended = Array.filter(Array.flatMap(program.body, topLevelClasses), (declaration) => {
    return isSchemaChain(declaration.superClass);
  });

  return Array.appendAll(bound, extended);
};

/**
 * Reports each schema a module of a component's directory defines outside its `-messages` module.
 */
const checkSchemas = (context: Context, program: ESTree.Program) => {
  Array.forEach(schemaDefinitions(program), (definition) => {
    context.report({
      messageId: 'schemaOutsideMessages',
      node: definition,
    });
  });
};

/**
 * Whether a module holds a component's schemas or no component at all: the `-messages` module, or a module named for
 * its directory that defines no `Html.component` (a stateless primitive's, which keeps its props schema beside its
 * view).
 */
const maySchema = (sourceCode: SourceCode, suffix: Option.Option<string>): boolean => {
  return Option.match(suffix, {
    onNone: () => {
      return !Array.isReadonlyArrayNonEmpty(componentConstructions(sourceCode));
    },
    onSome: (kind) => {
      return kind === MESSAGES;
    },
  });
};

/**
 * Keeps a stateful component's directory (a directory below `ui/` or `pages/`) to its file kinds. An `Html.component`
 * is defined only in the module named for its directory (`<c>/<c>.ts`), with its `init`, `update`, `view`, Commands and
 * Mounts. The modules beside it are named `<c>-<kind>.ts`: `-messages` (the Props, Model, Message and Events schemas
 * and the message constructors), `-state` (pure Model transitions), `-commands` (the Commands it issues, when its
 * module outgrows the size limits; `command-in-issuer-file` accepts them there), `-props` (the props it maps for its
 * children), `-queries` (query entries and Subscriptions) and `-stand-in` (the stand-ins of its placeholder) hold no
 * view; any other `<c>-<part>.ts` draws one part of its view. Its schemas (every top-level chain that starts from a
 * `Schema.*` or `UiSchema.*` constructor, as a value or as the superclass of a class such as `Schema.Class` or
 * `Schema.TaggedClass`: the `<Component>Props`, `<Component>Model`, `<Component>Message` and `<Component>Events` that
 * `@effect/ui`'s `AGENTS.md` names, and the schemas they are built from) live in `-messages` only, never in the
 * component, a part or another kind. A module named for its directory that defines no `Html.component` (a stateless
 * view, such as a primitive of the UI kit) keeps its props schema beside its view.
 */
export const componentFileKind = defineRule({
  create: (context) => {
    const place = modulePlace(context.filename);
    const suffix = componentSuffix(context.filename);

    return {
      Program: (node) => {
        if (place.stem !== place.directory) {
          checkDefinitions(context);
        }

        if (isInComponentDirectory(context.filename) && !maySchema(context.sourceCode, suffix)) {
          checkSchemas(context, node);
        }

        Option.match(suffix, {
          onNone: Function.constVoid,
          onSome: (kind) => {
            if (Array.contains(KINDS, kind)) {
              checkKind(context, kind);

              return;
            }

            checkPart(context, node);
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Keep a stateful component's directory to its file kinds.",
    },
    messages: {
      misplacedComponent: 'An `Html.component` is defined in the module named for its directory: `<c>/<c>.ts`. Move it into a directory of its own.',
      partWithoutView: 'A `<c>-<part>.ts` module draws a part of its component. Move what it holds into the kind it is (`-commands`, `-messages`, `-state`, `-props`, `-queries`, `-stand-in`), or out of the directory.',
      schemaOutsideMessages: "A component's schemas live in its `<c>-messages.ts` module. Move this schema there.",
      viewInKind: '`{{name}}` is a view in a `-{{kind}}` module, which holds no view. Move it into the component or a `<c>-<part>.ts` module.',
    },
    type: 'suggestion',
  },
});

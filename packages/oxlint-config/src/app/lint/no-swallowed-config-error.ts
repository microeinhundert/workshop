import { Array, Function, Match, MutableHashSet, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isStringLiteral } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The handlers that turn any failure into a value, or drop it: a Config error that goes through one is no longer a
 * failure.
 */
const SWALLOWING_HANDLERS = [
  'Effect.catch',
  'Effect.catchCause',
  'Effect.catchCauseFilter',
  'Effect.catchCauseIf',
  'Effect.catchEager',
  'Effect.catchFilter',
  'Effect.catchIf',
  'Effect.exit',
  'Effect.ignore',
  'Effect.ignoreCause',
  'Effect.match',
  'Effect.matchCause',
  'Effect.matchCauseEager',
  'Effect.matchCauseEffect',
  'Effect.matchCauseEffectEager',
  'Effect.matchEager',
  'Effect.matchEffect',
  'Effect.option',
  'Effect.orElseSucceed',
  'Effect.result',
];

/**
 * The tag of the failure a configuration read has.
 */
const CONFIG_ERROR_TAG = 'ConfigError';

/**
 * What the rule knows of the module it lints: the references to `effect`, and the names of the module-level effects
 * whose body reads configuration.
 */
interface ModuleReads {
  readonly bindings: MutableHashSet.MutableHashSet<string>;
  readonly references: References;
}

/**
 * The builders of a function that runs a generator body: `Effect.fn(function* () { … })`, or with a name first,
 * `Effect.fn('name')(function* () { … })`.
 */
const EFFECT_FUNCTION_BUILDERS = ['Effect.fn', 'Effect.fnUntraced', 'Effect.fnUntracedEager'];

/**
 * The builders called on a generator body itself: `Effect.gen(…)`, and the function builders, which take the body
 * directly too (`Effect.fn(function* () { … })`).
 */
const EFFECT_BODY_BUILDERS = ['Effect.gen', ...EFFECT_FUNCTION_BUILDERS];

/**
 * Whether a call reads configuration directly: a call of a member of `Config` (`Config.string('NAME')`).
 */
const isDirectConfigCall = (references: References, call: ESTree.CallExpression): boolean => {
  return isReferenceStartingWith(references, call.callee, 'Config.');
};

/**
 * Whether a node is a module-level effect whose body reads configuration: its name (`trigger`), or a call of it
 * (`setting()`).
 */
const isBoundConfigRead = (bindings: MutableHashSet.MutableHashSet<string>, node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return MutableHashSet.has(bindings, name);
    }),
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return callee.type === 'Identifier' && MutableHashSet.has(bindings, callee.name);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node reads configuration: a call or a member of `Config` (`Config.option(Config.string('NAME'))`), or a
 * module-level effect whose body does (`isBoundConfigRead`).
 */
const isConfigRead = ({ bindings, references }: ModuleReads, node: ESTree.Node): boolean => {
  const read = unwrapSyntax(node);

  return Match.value(read).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isDirectConfigCall(references, call) || isBoundConfigRead(bindings, call);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isReferenceStartingWith(references, member, 'Config.');
    }),
    Match.orElse((other) => {
      return isBoundConfigRead(bindings, other);
    }),
  );
};

/**
 * Whether a node is the module itself, or an export at its top level.
 */
const isModuleLevel = (node: ESTree.Node | null): boolean => {
  if (Predicate.isNull(node)) {
    return false;
  }

  return Match.value(node).pipe(
    Match.discriminator('type')('Program', Function.constTrue),
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return exported.parent.type === 'Program';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The module-level declarator a node sits in, if any: one whose declaration sits in the module or in an export of it.
 */
const topLevelDeclarator = (node: ESTree.Node): Option.Option<ESTree.VariableDeclarator> => {
  if (node.type === 'VariableDeclarator' && isModuleLevel(node.parent.parent)) {
    return Option.some(node);
  }

  return pipe(Option.fromNullishOr(node.parent), Option.flatMap(topLevelDeclarator));
};

/**
 * Whether a call is `Effect.fn(…)(…)`: the function a builder of `EFFECT_FUNCTION_BUILDERS` returns, called on a body.
 */
const isEffectFunctionCall = (references: References, call: ESTree.CallExpression): boolean => {
  if (call.callee.type !== 'CallExpression') {
    return false;
  }

  return isReferenceTo(references, call.callee.callee, EFFECT_FUNCTION_BUILDERS);
};

/**
 * Whether an initializer builds an effect from a generator body: `Effect.gen(…)` or `Effect.fn(…)(…)`.
 */
const buildsEffectBody = (references: References, init: ESTree.Node): boolean => {
  const built = unwrapSyntax(init);

  if (built.type !== 'CallExpression') {
    return false;
  }

  return isReferenceTo(references, built.callee, EFFECT_BODY_BUILDERS) || isEffectFunctionCall(references, built);
};

/**
 * The name a declarator binds and the effect it builds from a generator body, where it binds one name to one.
 */
const effectBodyName = (references: References, declarator: ESTree.VariableDeclarator): Option.Option<string> => {
  if (declarator.id.type !== 'Identifier') {
    return Option.none();
  }

  const { name } = declarator.id;

  return pipe(
    Option.fromNullishOr(declarator.init),
    Option.filter((init) => {
      return buildsEffectBody(references, init);
    }),
    Option.as(name),
  );
};

/**
 * The name of the module-level effect a configuration read sits in the body of: a `const` whose initializer is
 * `Effect.gen(…)` or `Effect.fn(…)(…)`.
 */
const readingBinding = (references: References, read: ESTree.CallExpression): Option.Option<string> => {
  return pipe(
    topLevelDeclarator(read),
    Option.flatMap((declarator) => {
      return effectBodyName(references, declarator);
    }),
  );
};

/**
 * Whether an argument names the `ConfigError` tag: the string itself, or an array of tags that has it.
 */
const namesConfigError = (tags: ESTree.Node): boolean => {
  if (isStringLiteral(tags)) {
    return tags.value === CONFIG_ERROR_TAG;
  }

  if (tags.type !== 'ArrayExpression') {
    return false;
  }

  return Array.some(tags.elements, (element) => {
    return isStringLiteral(element) && element.value === CONFIG_ERROR_TAG;
  });
};

/**
 * Whether an argument is a tag or an array of tags, which tells the arguments of `catchTag` from the effect a
 * data-first call starts with.
 */
const isTagArgument = (argument: ESTree.Node): boolean => {
  return isStringLiteral(argument) || argument.type === 'ArrayExpression';
};

/**
 * Whether a call is `Effect.catchTag('ConfigError', …)` or `Effect.catchTag(['ConfigError', …], …)`, piped or
 * data-first, or has an `orElse` fallback (a second function after the tag), which catches every unmatched tag.
 */
const isCatchTagOfConfigError = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return false;
  }

  const tagIndex = Array.findFirstIndex(call.arguments, isTagArgument);

  if (Option.isNone(tagIndex)) {
    return false;
  }

  const fromTag = Array.drop(call.arguments, tagIndex.value);

  return Option.exists(Array.head(fromTag), namesConfigError) || Predicate.isTupleOfAtLeast(fromTag, 3);
};

/**
 * Whether an argument is an object with a handler for the `ConfigError` tag.
 */
const hasConfigErrorHandler = (handlers: ESTree.Node): boolean => {
  if (handlers.type !== 'ObjectExpression') {
    return false;
  }

  return Array.some(handlers.properties, (property) => {
    return property.type === 'Property' && Option.contains(staticKeyName(property), CONFIG_ERROR_TAG);
  });
};

/**
 * Whether a call is `Effect.catchTags({ ConfigError: … })`, piped or data-first, or has an `orElse` fallback (a
 * function after the handler object), which catches every unmatched tag.
 */
const isCatchTagsOfConfigError = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTags'])) {
    return false;
  }

  const handlersIndex = Array.findFirstIndex(call.arguments, (argument) => {
    return argument.type === 'ObjectExpression';
  });

  if (Option.isNone(handlersIndex)) {
    return false;
  }

  const fromHandlers = Array.drop(call.arguments, handlersIndex.value);

  return Option.exists(Array.head(fromHandlers), hasConfigErrorHandler) || Predicate.isTupleOfAtLeast(fromHandlers, 2);
};

/**
 * Whether a node is a handler that swallows a failure: `Effect.orElseSucceed(…)`, `Effect.ignore`, `Effect.catch(…)`,
 * or `Effect.catchTag('ConfigError', …)`, called or passed as it is.
 */
const isSwallowingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, SWALLOWING_HANDLERS)) {
    return true;
  }

  if (step.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, step.callee, SWALLOWING_HANDLERS)) {
    return true;
  }

  return isCatchTagOfConfigError(references, step) || isCatchTagsOfConfigError(references, step);
};

/**
 * Whether a call swallows the failure of a configuration read: a `pipe` of a read through such a handler, or such a
 * handler called data-first on a read.
 */
const swallowsConfigError = (module: ModuleReads, call: ESTree.CallExpression): boolean => {
  const { references } = module;

  const piped = Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isConfigRead(module, value)) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isSwallowingStep(references, step);
    });
  });

  const dataFirst = pipe(
    Array.head(call.arguments),
    Option.exists((first) => {
      return isSwallowingStep(references, call) && isConfigRead(module, first);
    }),
  );

  if (piped || dataFirst) {
    return true;
  }

  return isReferenceTo(references, call.callee, ['Config.orElse']);
};

/**
 * Bans swallowing the failure of a configuration read: a `Config.*` effect piped into `Effect.orElseSucceed`,
 * `Effect.ignore`, `Effect.exit`, `Effect.match` (and its `Eager`, `Effect`, `Cause`, `CauseEager`, `CauseEffect` and
 * `CauseEffectEager` forms), `Effect.catch` (and its `Eager`, `If`, `Filter`, `CauseIf` and `CauseFilter` forms),
 * `Effect.catchTag('ConfigError', …)` or `Effect.catchTags({ ConfigError })`, or either of those two with an `orElse`
 * fallback. A module-level `const` built with `Effect.gen`, `Effect.fn` or `Effect.fnUntraced` whose body reads
 * `Config` counts as a read too, by its name or a call of it, since a read wrapped in one is swallowed the same way
 * (#2285); one declared inside a function is not followed, and the name is matched without a scope lookup, so a local
 * of the same name counts as the module's. `Config.option` turns only a missing setting into `None`; a value that is
 * present but invalid, or a source that errors, still fails, and swallowing that failure treats a wrong value as unset,
 * which shows up later as a failure of whatever the setting configures. Map the failure to a typed one that names the
 * setting (`Effect.mapError`).
 */
export const noSwallowedConfigError = defineRule({
  create: (context) => {
    const module: ModuleReads = {
      bindings: MutableHashSet.empty<string>(),
      references: packageAndGlobalReferences(context.sourceCode, 'effect'),
    };

    return {
      CallExpression: (node) => {
        // A `const` is read only after it is declared, so its body has been visited before a use of it is checked.
        if (isDirectConfigCall(module.references, node)) {
          Option.match(readingBinding(module.references, node), {
            onNone: Function.constVoid,
            onSome: (name) => {
              MutableHashSet.add(module.bindings, name);
            },
          });
        }

        if (!swallowsConfigError(module, node)) {
          return;
        }

        context.report({
          messageId: 'swallowedConfigError',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow swallowing the failure of a Config read into a default or ignoring it.',
    },
    messages: {
      swallowedConfigError:
        'This turns the failure of a configuration read into a default or drops it, so a setting that is present but invalid reads as unset and fails later, far from its cause. `Config.option` already turns a missing setting into `None`; map any other failure to a typed one that names the setting, with `Effect.mapError`.',
    },
    type: 'problem',
  },
});

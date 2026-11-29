import { Array, Match, Option, pipe, Predicate, RegExp } from 'effect';
import { type Context, defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * A function the rule inspects: an arrow, a function expression or a function declaration.
 */
type InspectedFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * Whether an expression is a call of `Effect.gen` itself, not of a method of its result such as `.pipe`.
 */
const isEffectGen = (references: References, node: ESTree.Node | null): boolean => {
  return node?.type === 'CallExpression' && isReferenceTo(references, node.callee, ['Effect.gen']);
};

/**
 * Whether a function is handed straight to a call, as `it.effect('…', () => Effect.gen(…))` is: the callee decides
 * the callback's shape, so it is not a wrapper of its own.
 */
const isCallArgument = (node: InspectedFunction): boolean => {
  const { parent } = node;

  return (
    parent?.type === 'CallExpression' &&
    Array.some(parent.arguments, (argument) => {
      return argument === node;
    })
  );
};

/**
 * The argument of a block body's only statement, when that statement returns it.
 */
const onlyReturned = (block: ESTree.BlockStatement): Option.Option<ESTree.Node | null> => {
  return Option.flatMap(Array.get(block.body, 0), (statement) => {
    if (!Predicate.isTupleOf(block.body, 1) || statement.type !== 'ReturnStatement') {
      return Option.none();
    }

    return Option.some(statement.argument);
  });
};

/**
 * The expression a function body is alone: an arrow's expression body, or the argument of a block body's only
 * statement when that statement returns it.
 */
const soleResult = ({ body }: InspectedFunction): Option.Option<ESTree.Node | null> => {
  if (Predicate.isNullish(body)) {
    return Option.none();
  }

  return Match.value(body).pipe(
    Match.when(
      {
        type: 'BlockStatement',
      },
      onlyReturned,
    ),
    Match.orElse((expression) => {
      return Option.some<ESTree.Node | null>(expression);
    }),
  );
};

/**
 * Reports a function whose body is nothing but `Effect.gen(…)`, which `Effect.fnUntraced` writes directly.
 */
const reportWrapper = (context: Context, references: References, node: InspectedFunction) => {
  const wrapsEffectGen = Option.exists(soleResult(node), (result) => {
    return isEffectGen(references, result);
  });

  if (isCallArgument(node) || !wrapsEffectGen) {
    return;
  }

  context.report({
    messageId: 'effectGenWrapper',
    node,
  });
};

/**
 * Whether a call is `Effect.fnUntraced(…)`, which opens no span: `Effect.gen` is the same effect. A named
 * `Effect.fn('name')(…)` opens a span that `Effect.gen` would drop.
 */
const isFunctionBuilder = (references: References, call: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, call.callee, ['Effect.fnUntraced']);
};

/**
 * The generator a declarator hands to `Effect.fnUntraced(…)`, none for any other initializer.
 */
const generatorOfFunctionBuilder = (references: References, declarator: ESTree.VariableDeclarator): Option.Option<ESTree.Node> => {
  return Option.fromNullishOr(declarator.init).pipe(
    Option.filter(isNodeOfType('CallExpression')),
    Option.filter((call) => {
      return isFunctionBuilder(references, call);
    }),
    Option.flatMap((call) => {
      return Array.get(call.arguments, 0);
    }),
  );
};

/**
 * Whether a function is a generator.
 */
const isGeneratorFunction: Predicate.Predicate<ESTree.Function> = ({ generator }) => {
  return generator;
};

/**
 * Whether a function takes no parameters.
 */
const takesNoParameters: Predicate.Predicate<ESTree.Function> = ({ params }) => {
  return Array.isReadonlyArrayEmpty(params);
};

/**
 * Whether a node is a generator function without parameters.
 */
const isParameterlessGenerator: Predicate.Predicate<ESTree.Node> = pipe(isNodeOfType('FunctionExpression'), Predicate.compose(isGeneratorFunction), Predicate.compose(takesNoParameters));

/**
 * Whether a reference is a read that calls the binding, as `name()` does.
 */
const isCall = (reference: Variable['references'][number]): boolean => {
  const { parent } = reference.identifier;

  return parent?.type === 'CallExpression' && parent.callee === reference.identifier;
};

/**
 * Whether a binding is read exactly once in its module, and that read calls it.
 */
const isCalledOnce = (variable: Variable): boolean => {
  const reads = Array.filter(variable.references, (reference) => {
    return reference.isRead();
  });

  return Predicate.isTupleOf(reads, 1) && Array.every(reads, isCall);
};

/**
 * Reports a parameterless `Effect.fnUntraced` function that its module calls exactly once: it is a one-shot
 * effect, which `Effect.gen` writes as a constant.
 */
const reportOneShot = (context: Context, references: References, declarator: ESTree.VariableDeclarator) => {
  const isOneShot = Option.exists(generatorOfFunctionBuilder(references, declarator), isParameterlessGenerator) && Array.some(context.sourceCode.getDeclaredVariables(declarator), isCalledOnce);

  if (isOneShot) {
    context.report({
      messageId: 'oneShotFunction',
      node: declarator,
    });
  }
};

/**
 * Whether an expression names a service class: an identifier or the last member of a path (`Digest.Digest`) that starts
 * with a capital followed by a lowercase letter (PascalCase), as a service class does, where an effect constant
 * (`currentCaller`, `STEPS`) does not.
 */
const isServiceReference = (node: ESTree.Node | null | undefined): boolean => {
  const name = Match.value(node).pipe(
    Match.when(
      {
        type: 'Identifier',
      },
      ({ name: identifier }) => {
        return Option.some(identifier);
      },
    ),
    Match.when(
      {
        type: 'MemberExpression',
      },
      (member) => {
        return memberName(member);
      },
    ),
    Match.orElse(Option.none<string>),
  );

  return Option.exists(name, (value) => {
    return /^\p{Lu}\p{Ll}/u.test(value);
  });
};

/**
 * Whether a node is a delegating yield, `yield* …`.
 */
const isDelegatingYield = (node: ESTree.Node | null | undefined): node is ESTree.YieldExpression => {
  return node?.type === 'YieldExpression' && node.delegate;
};

/**
 * Whether a declarator is initialized with `yield*` of a service reference.
 */
const yieldsService: Predicate.Predicate<ESTree.VariableDeclarator> = ({ init }) => {
  return isDelegatingYield(init) && isServiceReference(init.argument);
};

/**
 * Whether a call is made on a member of the named binding, `name.method(…)`.
 */
const isCallOnBinding = (name: string): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ callee }) => {
    return callee.type === 'MemberExpression' && isIdentifierNamed(callee.object, name);
  };
};

/**
 * The service a statement binds with `const name = yield* Service;`, as the binding's name; none for any other
 * statement, and for a yield of a call, which does more than read a service.
 */
const boundService = (statement: ESTree.Node): Option.Option<string> => {
  if (statement.type !== 'VariableDeclaration' || !Predicate.isTupleOf(statement.declarations, 1)) {
    return Option.none();
  }

  return Array.get(statement.declarations, 0).pipe(
    Option.filter(yieldsService),
    Option.flatMap(({ id }) => {
      return Option.liftPredicate(id, isNodeOfType('Identifier'));
    }),
    Option.map(({ name }) => {
      return name;
    }),
  );
};

/**
 * The call a statement returns with `return yield* name.method(…)` on the given binding, none for any other
 * statement.
 */
const returnedServiceCall = (statement: ESTree.Node, name: string): Option.Option<ESTree.CallExpression> => {
  return Option.liftPredicate(statement, isNodeOfType('ReturnStatement')).pipe(
    Option.flatMap(({ argument }) => {
      return Option.liftPredicate(argument, isDelegatingYield);
    }),
    Option.flatMapNullishOr(({ argument }) => {
      return argument;
    }),
    Option.filter((call): call is ESTree.CallExpression => {
      return isNodeOfType('CallExpression')(call) && isCallOnBinding(name)(call);
    }),
  );
};

/**
 * Whether the text of any argument mentions the name, which then needs the binding the generator makes.
 */
const mentionsName = (context: Context, call: ESTree.CallExpression, name: string): boolean => {
  const mention = new RegExp.RegExp(globalThis.String.raw`(?<![\p{L}\p{N}_$])${RegExp.escape(name)}(?![\p{L}\p{N}_$])`, 'u');

  return Array.some(call.arguments, (argument) => {
    return mention.test(context.sourceCode.getText(argument));
  });
};

/**
 * Whether the two statements of a generator bind a service and return one call of it, whose arguments do not use the
 * binding.
 */
const isServiceCall = (context: Context, binding: ESTree.Node, returned: ESTree.Node): boolean => {
  return Option.exists(boundService(binding), (name) => {
    return Option.exists(returnedServiceCall(returned, name), (call) => {
      return !mentionsName(context, call, name);
    });
  });
};

/**
 * Whether a callee is `Effect.fn` itself or the `Effect.fn('name')` call that returns the builder.
 */
const isNamedFunctionBuilder = (references: References, callee: ESTree.Node): boolean => {
  const builders: readonly ESTree.Node[] = Match.value(callee).pipe(
    Match.discriminator('type')('CallExpression', (curried) => {
      return [curried, curried.callee];
    }),
    Match.orElse((plain) => {
      return [plain];
    }),
  );

  return Array.some(builders, (builder) => {
    return isReferenceTo(references, builder, ['Effect.fn']);
  });
};

/**
 * The diagnostic for a service-calling generator, chosen from the call that wraps it: `Effect.fn` (named or curried)
 * keeps its span and takes an arrow that returns `Service.use(…)`; `Effect.fnUntraced` opens no span, so its wrapper
 * is dropped, and the pipe arguments it also receives go onto the returned call; any other wrapper is dropped too.
 */
const serviceUseMessageId = (references: References, node: ESTree.Function): 'serviceUse' | 'serviceUseFn' | 'serviceUsePiped' => {
  const { parent } = node;

  if (parent?.type !== 'CallExpression' || parent.arguments[0] !== node) {
    return 'serviceUse';
  }

  const { callee } = parent;

  if (isNamedFunctionBuilder(references, callee)) {
    return 'serviceUseFn';
  }

  if (isFunctionBuilder(references, parent) && parent.arguments.length > 1) {
    return 'serviceUsePiped';
  }

  return 'serviceUse';
};

/**
 * Reports a generator that only binds a service and returns one call of it, which `Service.use` writes directly.
 */
const reportServiceCall = (context: Context, references: References, node: ESTree.Function) => {
  if (!node.generator || node.body?.type !== 'BlockStatement') {
    return;
  }

  const statements = node.body.body;

  const isServicePair =
    Predicate.isTupleOf(statements, 2) &&
    Option.exists(Option.all([Array.get(statements, 0), Array.get(statements, 1)]), ([binding, returned]) => {
      return isServiceCall(context, binding, returned);
    });

  if (isServicePair) {
    context.report({
      messageId: serviceUseMessageId(references, node),
      node,
    });
  }
};

/**
 * Rejects a function that only wraps and returns `Effect.gen(…)`; Effect's guidance writes it with
 * `Effect.fnUntraced(function* (…) { … })` (or `Effect.fn` with a span name), which also takes its parameters. A
 * function that adds to the effect, such as `.pipe(…)`, or does anything before returning it, is not a wrapper, and
 * neither is a callback handed straight to a call, such as a test's `() => Effect.gen(…)`. It also rejects a
 * parameterless `Effect.fnUntraced` function that its module calls exactly once, which is an `Effect.gen` constant;
 * a function that takes parameters or is reused stays, and so does a named `Effect.fn('name')`, whose span
 * `Effect.gen` would drop. A generator that only binds a service (`const service = yield* Service;`) and returns one
 * call of it (`return yield* service.method(…)`) is the service's `use` written out, which it rejects too.
 */
export const noEffectGenWrapper = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ArrowFunctionExpression: (node) => {
        reportWrapper(context, references, node);
      },
      FunctionDeclaration: (node) => {
        reportWrapper(context, references, node);
      },
      FunctionExpression: (node) => {
        reportWrapper(context, references, node);
        reportServiceCall(context, references, node);
      },
      VariableDeclarator: (node) => {
        reportOneShot(context, references, node);
      },
    };
  },
  meta: {
    docs: {
      description:
        'Disallow a function that only wraps and returns Effect.gen, a one-shot parameterless Effect.fnUntraced, and a generator that only yields a service and calls it; write them with Effect.fnUntraced or Effect.fn, as an Effect.gen constant, or with Service.use.',
    },
    messages: {
      effectGenWrapper: 'This function only wraps `Effect.gen`. Write it as `Effect.fnUntraced(function* (…) { … })`, or `Effect.fn` with a span name.',
      oneShotFunction: 'This parameterless `Effect.fnUntraced` function is called once. Write it as an `Effect.gen` constant.',
      serviceUse: 'This generator only yields a service and calls it. Drop the wrapper: write a plain function that returns `Service.use((service) => service.method(…))`.',
      serviceUseFn: 'This generator only yields a service and calls it. Keep `Effect.fn` (its span stays) and pass an arrow that returns `Service.use((service) => service.method(…))`.',
      serviceUsePiped: 'This generator only yields a service and calls it. Drop the `Effect.fnUntraced` wrapper: write a plain function that returns `Service.use((service) => service.method(…))`, and pipe the extra arguments onto that call.',
    },
    type: 'suggestion',
  },
});

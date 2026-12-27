import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isServiceCall } from '../../shared/lib/effect/service-call-generator.ts';
import { isNodeOfType, listContainsNode } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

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
 * Whether a pipe ends in running the effect (`Effect.runPromise`), which makes the function a boundary that returns the
 * run's result, not an effect.
 */
const endsInRun = (references: References, steps: readonly ESTree.Node[]): boolean => {
  return Option.exists(Array.last(steps), (last) => {
    return isReferenceStartingWith(references, last, 'Effect.run');
  });
};

/**
 * Whether an expression is `Effect.gen(…).pipe(…)`, whose pipe arguments `Effect.fnUntraced` takes after the generator,
 * and the pipe does not end in running the effect.
 */
const isPipedEffectGen = (references: References, node: ESTree.Node | null): boolean => {
  return Match.value(node).pipe(
    Match.when(
      {
        type: 'CallExpression',
      },
      (call) => {
        return Option.exists(pipeCall(references, call), ({ steps, value }) => {
          return isEffectGen(references, value) && !endsInRun(references, steps);
        });
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an expression is `Effect.gen(…)`, alone or piped.
 */
const isWrappedEffectGen = (references: References, node: ESTree.Node | null): boolean => {
  return isEffectGen(references, node) || isPipedEffectGen(references, node);
};

/**
 * Whether a node calls a function or a constructor.
 */
const isInvocation = pipe(isNodeOfType('CallExpression'), Predicate.or(isNodeOfType('NewExpression')));

/**
 * The call or constructor a function is handed straight to, as in `it.effect('…', () => Effect.gen(…))`.
 */
const receivingInvocation = (node: InspectedFunction) => {
  return pipe(
    Option.fromNullishOr(node.parent),
    Option.filter(isInvocation),
    Option.filter((invocation) => {
      return listContainsNode(invocation.arguments, node);
    }),
  );
};

/**
 * The functions of `effect/cli` that take the handler of a command.
 */
const HANDLER_TAKERS = ['Command.make', 'Command.withHandler'];

/**
 * The message for a function that only wraps `Effect.gen`: `effectGenWrapper` for one of its own, and `commandHandler`
 * for the handler of a command ({@link HANDLER_TAKERS}), which `Effect.fn` gives its span. None for a callback of any
 * other call, whose callee decides the callback's shape.
 */
const wrapperMessage = (references: References, node: InspectedFunction): Option.Option<string> => {
  return Option.match(receivingInvocation(node), {
    onNone: Function.constant(Option.some('effectGenWrapper')),
    onSome: ({ callee }) => {
      return Option.liftPredicate('commandHandler', () => {
        return isReferenceTo(references, callee, HANDLER_TAKERS);
      });
    },
  });
};

/**
 * Whether an expression runs no code of its own when it is evaluated: an identifier, a literal, a function expression,
 * a member access of such an expression, or a template literal of them. A call is not, so a `const` that holds one
 * cannot move into the generator without changing when it runs.
 */
const isSideEffectFree = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', 'Literal', 'ArrowFunctionExpression', 'FunctionExpression', Function.constTrue),
    Match.discriminator('type')('MemberExpression', ({ computed, object, property }) => {
      return Array.every(computed ? [object, property] : [object], isSideEffectFree);
    }),
    Match.discriminator('type')('TemplateLiteral', ({ expressions }) => {
      return Array.every(expressions, isSideEffectFree);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a declarator holds an initializer that runs no code of its own.
 */
const hasSideEffectFreeInit = ({ init }: ESTree.VariableDeclarator): boolean => {
  return Predicate.isNotNullish(init) && isSideEffectFree(init);
};

/**
 * Whether a statement only binds `const`s of side-effect free initializers, which the generator can bind itself.
 */
const isConstBinding = (statement: ESTree.Node): boolean => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('VariableDeclaration', ({ declarations, kind }) => {
      return kind === 'const' && Array.every(declarations, hasSideEffectFreeInit);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The argument of a block body's last statement, when that statement returns it and every statement before it only
 * binds `const`s of side-effect free initializers.
 */
const returnedAfterConsts = (block: ESTree.BlockStatement): Option.Option<ESTree.Node | null> => {
  return Option.flatMap(Array.last(block.body), (statement) => {
    if (statement.type !== 'ReturnStatement' || !Array.every(Array.dropRight(block.body, 1), isConstBinding)) {
      return Option.none();
    }

    return Option.some(statement.argument);
  });
};

/**
 * The expression a function body comes down to: an arrow's expression body, or the argument of a block body's last
 * statement when that statement returns it after nothing but `const` bindings.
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
      returnedAfterConsts,
    ),
    Match.orElse((expression) => {
      return Option.some<ESTree.Node | null>(expression);
    }),
  );
};

/**
 * Reports a function whose body is nothing but `const` bindings and `Effect.gen(…)`, alone or piped, which
 * `Effect.fnUntraced` writes directly: the bindings move into the generator and the pipe arguments follow it.
 */
const reportWrapper = (context: Context, references: References, node: InspectedFunction) => {
  const wrapsEffectGen = Option.exists(soleResult(node), (result) => {
    return isWrappedEffectGen(references, result);
  });

  const messageId = wrapperMessage(references, node);

  if (Option.isNone(messageId) || !wrapsEffectGen) {
    return;
  }

  context.report({
    messageId: messageId.value,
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

  if (isFunctionBuilder(references, parent) && Predicate.isTupleOfAtLeast(parent.arguments, 2)) {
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

  if (Predicate.isTupleOf(statements, 2) && isServiceCall(context, statements[0], statements[1])) {
    context.report({
      messageId: serviceUseMessageId(references, node),
      node,
    });
  }
};

/**
 * Rejects a function that only binds `const`s and returns `Effect.gen(…)` or `Effect.gen(…).pipe(…)`; Effect's guidance
 * writes it with `Effect.fnUntraced(function* (…) { … }, …pipeArguments)` (or `Effect.fn` with a span name), which also
 * takes its parameters, binds the `const`s inside the generator and applies the pipe arguments. A function that does
 * anything else before returning the effect, or pipes it into a run (`Effect.runPromise`), is not a wrapper, and
 * neither is a callback handed straight to a call, such as a test's `() => Effect.gen(…)`, but for the handler of a
 * command (`Command.make`, `Command.withHandler`), which `Effect.fn('<name>Command')` writes with a span of its own. It
 * also rejects a
 * parameterless `Effect.fnUntraced` function that its module calls exactly once, which is an `Effect.gen` constant; a
 * function that takes parameters or is reused stays, and so does a named `Effect.fn('name')`, whose span `Effect.gen`
 * would drop. A generator that only binds a service (`const service = yield* Service;`) and returns one call of it
 * (`return yield* service.method(…)`) is the service's `use` written out, which it rejects too.
 */
export const noEffectGenWrapper = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/cli');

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
      commandHandler: "This command handler only wraps `Effect.gen`, so the command opens no span. Write it as `Effect.fn('<name>Command')(function* (input) { … }, …pipeArguments)`, and bind any constants inside the generator.",
      effectGenWrapper: 'This function only binds constants and wraps `Effect.gen`. Write it as `Effect.fnUntraced(function* (…) { … }, …pipeArguments)`, or `Effect.fn` with a span name, and bind the constants inside the generator.',
      oneShotFunction: 'This parameterless `Effect.fnUntraced` function is called once. Write it as an `Effect.gen` constant.',
      serviceUse: 'This generator only yields a service and calls it. Drop the wrapper: write a plain function that returns `Service.use((service) => service.method(…))`.',
      serviceUseFn: 'This generator only yields a service and calls it. Keep `Effect.fn` (its span stays) and pass an arrow that returns `Service.use((service) => service.method(…))`.',
      serviceUsePiped: 'This generator only yields a service and calls it. Drop the `Effect.fnUntraced` wrapper: write a plain function that returns `Service.use((service) => service.method(…))`, and pipe the extra arguments onto that call.',
    },
    type: 'suggestion',
  },
});

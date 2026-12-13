import { allPipelines, type Command, commandWords, type For, type Script, type Span, type Word } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Number, Option, pipe } from 'effect';

import { partsText } from '#src/features/protection/model/line-variables.ts';
import { arithmeticBindings, bound, type FoundBinding, partsBindings, simpleBindings } from '#src/features/protection/model/program-bindings.ts';

/**
 * One place a command line binds a variable (`FoundBinding`: its name, kind, words and whether it only sets it).
 */
export interface Binding extends FoundBinding {
  /**
   * The span of a loop whose header binds it.
   */
  readonly scope: Option.Option<Span>;
  /**
   * The span of the command that binds it.
   */
  readonly span: Span;
  /**
   * Whether it runs unconditionally in the line's own shell before every command after it: a top-level statement of its
   * own, not sent to the background, not after `&&` or `||`, not in a pipe.
   */
  readonly straight: boolean;
}

/**
 * What a command binds itself, and the span of the loop whose header binds it, if any.
 */
interface CommandBindings {
  readonly found: readonly FoundBinding[];
  readonly scope: Option.Option<Span>;
}

/**
 * The binding of a `for … in` loop's variable: a `list` of its words, or `unknown` when it runs over the positional
 * parameters (`for i; do`).
 */
const loopBinding = (variable: string, items: Option.Option<readonly Word[]>): FoundBinding => {
  return Option.match(items, {
    onNone: () => {
      return bound('unknown')(variable);
    },
    onSome: (words) => {
      return {
        defines: true,
        kind: 'list',
        name: variable,
        words,
      };
    },
  });
};

/**
 * What a `select` loop binds besides its variable: `REPLY`, the line it reads from its input, which the line does not
 * hold (as `read` binds it); nothing for a `for` loop.
 */
const menuReply = (keyword: For['keyword']): readonly FoundBinding[] => {
  return Match.value(keyword).pipe(
    Match.when('for', Function.constant<readonly FoundBinding[]>([])),
    Match.when('select', () => {
      return [bound('unknown')('REPLY')];
    }),
    Match.exhaustive,
  );
};

/**
 * The bindings of a command that is no loop.
 */
const unscoped = (found: readonly FoundBinding[]): CommandBindings => {
  return {
    found,
    scope: Option.none(),
  };
};

/**
 * What a command binds besides what the expansions of its words bind: a simple command's assignments and program, a
 * `for` loop's variable (and a `select` loop's `REPLY`), and the arithmetic of `((…))` and of a C-style `for` header,
 * whose loop is their scope.
 */
const ownBindings = (command: Command): CommandBindings => {
  return Match.value(command).pipe(
    Match.tag('SimpleCommand', (simple) => {
      return unscoped(simpleBindings(simple));
    }),
    Match.tag('For', ({ items, keyword, span, variable }) => {
      return {
        found: [loopBinding(variable, items), ...menuReply(keyword)],
        scope: Option.some(span),
      };
    }),
    Match.tag('ArithmeticFor', ({ header, span }) => {
      return {
        found: arithmeticBindings(partsText(header.parts)),
        scope: Option.some(span),
      };
    }),
    Match.tag('ArithmeticCommand', ({ expression }) => {
      return unscoped(arithmeticBindings(partsText(expression.parts)));
    }),
    Match.orElse(() => {
      return unscoped([]);
    }),
  );
};

/**
 * The variables a command binds itself, outside the scripts it nests (what the expansions of its words bind
 * included), and the span of the loop whose header binds them, if any.
 */
const commandBindings = (command: Command): CommandBindings => {
  const own = ownBindings(command);

  const expanded = Array.flatMap(commandWords(command), ({ parts }) => {
    return partsBindings(parts);
  });

  return {
    found: [...own.found, ...expanded],
    scope: own.scope,
  };
};

/**
 * The commands of a script that run unconditionally in its own shell, one after another: each top-level statement's
 * first pipeline when it is a lone command and the statement is not sent to the background.
 */
const straightCommands = (script: Script): readonly Command[] => {
  return Array.flatMap(script.statements, ({ background, body }) => {
    return pipe(
      Array.head(body.pipelines),
      Option.filter(({ commands }) => {
        return !background && commands.length === 1;
      }),
      Option.flatMap(({ commands }) => {
        return Array.head(commands);
      }),
      Option.toArray,
    );
  });
};

/**
 * Whether a command is one of the given nodes of its syntax tree, compared by identity: two commands of the same text
 * at the same offset of different scripts are different commands.
 */
const isAmong = (commands: readonly Command[], command: Command) => {
  return Array.some(commands, (candidate) => {
    return candidate === command;
  });
};

/**
 * Every variable binding of a script, anywhere in it (compound commands, function bodies and substitutions included),
 * in the order the script holds them. The scripts its wrappers run (`sh -c`) are scripts of their own.
 */
export const lineBindings = (script: Script): readonly Binding[] => {
  const straight = straightCommands(script);

  return Array.flatMap(allPipelines(script), ({ commands }) => {
    return Array.flatMap(commands, (command) => {
      const { found, scope } = commandBindings(command);

      return Array.map(found, (binding): Binding => {
        return {
          ...binding,
          scope,
          span: command.span,
          straight: isAmong(straight, command),
        };
      });
    });
  });
};

/**
 * The bindings of a name.
 */
export const bindingsOf = (bindings: readonly Binding[], name: string) => {
  return Array.filter(bindings, (binding) => {
    return binding.name === name;
  });
};

/**
 * Whether a binding sets its variable before the given offset of its script, whatever ran in between: the header of a
 * loop that holds the offset, or a straight binding that ends before it.
 */
export const holdsAt = (binding: Binding, offset: number) => {
  const inScope = Option.exists(binding.scope, ({ end, start }) => {
    return Number.between(offset, {
      maximum: end,
      minimum: start,
    });
  });

  if (inScope) {
    return true;
  }

  return binding.straight && binding.span.end <= offset;
};

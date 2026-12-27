import { Array, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../node-ancestors.ts';
import { isReferenceTo, type References } from '../references.ts';

/**
 * The constructor of a Command class below the package: `class SaveNote extends Command.Service<SaveNote>()(…)`.
 */
const COMMAND_SERVICE = 'Command.Service';

/**
 * The constructor of a Command whose body needs nothing else: `Command.make('notes/MintId', body)`.
 */
const COMMAND_MAKE = 'Command.make';

/**
 * Whether a class extends `Command.Service<Self>()(…)`.
 */
const isCommandServiceClass = (references: References, node: ESTree.Node): boolean => {
  if ((node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') || node.superClass?.type !== 'CallExpression') {
    return false;
  }

  const service = node.superClass.callee;

  return service.type === 'CallExpression' && isReferenceTo(references, service.callee, [COMMAND_SERVICE]);
};

/**
 * Whether a node is a call of `Command.make`.
 */
const isCommandMake = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, [COMMAND_MAKE]);
};

/**
 * Whether a node lies inside a command: a `Command.Service` class or a `Command.make` call.
 */
export const isInsideCommand = (references: References, node: ESTree.Node): boolean => {
  return Array.some(ancestorsBelowProgram(node), (ancestor) => {
    return isCommandServiceClass(references, ancestor) || isCommandMake(references, ancestor);
  });
};

/**
 * Whether a node lies in the initializer of a variable that a command reads, as the handler
 * `const mint = save.pipe(Effect.match(cases))` that `Command.make('notes/MintId', mint)` is given.
 */
export const isInHandlerOfCommand = (references: References, node: ESTree.Node): boolean => {
  return pipe(
    ancestorsBelowProgram(node),
    Array.filter((ancestor) => {
      return ancestor.type === 'VariableDeclarator';
    }),
    Array.flatMap((ancestor) => {
      return references.sourceCode.getDeclaredVariables(ancestor);
    }),
    Array.flatMap((variable) => {
      return variable.references;
    }),
    Array.some((reference) => {
      return isInsideCommand(references, reference.identifier);
    }),
  );
};

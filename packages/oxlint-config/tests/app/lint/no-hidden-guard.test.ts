import { noHiddenGuard } from '#src/app/lint/no-hidden-guard.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'hiddenGuard',
};

ruleTester.run('house/no-hidden-guard', noHiddenGuard, {
  invalid: [
    {
      code: 'const isLiteral = (node: Node): boolean => { return node.type === "Literal"; };',
      errors: [ERROR],
      name: 'the field of a case compared',
    },
    {
      code: 'const isLiteral = (node: Node): boolean => node.type === "Literal" || node.type === "Template";',
      errors: [ERROR],
      name: 'one of two cases, in an expression body',
    },
    {
      code: 'const isRunning = (run: Run): boolean => { return Run.guards.Running(run); };',
      errors: [ERROR],
      name: 'the guard of a union',
    },
    {
      code: 'const isEscaped = (index: number, part: Part): boolean => { return Predicate.isTagged(part, "Escaped"); };',
      errors: [ERROR],
      name: 'a guard of Predicate, on the second parameter',
    },
    {
      code: 'function isText(value: string | number): boolean { return Predicate.isString(value); }',
      errors: [ERROR],
      name: 'a function declaration',
    },
  ],
  valid: [
    'const isLiteral = (node: Node) => { return node.type === "Literal"; };',
    'const isZero = (node: Node): node is Literal => { return node.type === "Literal" && node.value === 0; };',
    'const isZero = (node: Node): boolean => { return node.type === "Literal" && node.value === 0; };',
    'const isOther = (node: Node): boolean => { return node.type !== "Literal"; };',
    'const isOther = (token: Token): boolean => { return !Token.guards.Mark(token); };',
    'const isOpen = (lane: Lane): boolean => { return lane.state === "open"; };',
    'const isInside = (node: Node): boolean => { return node.parent.type === "Program"; };',
    'const isRunning = (run: Run): boolean => { return other.type === "Running"; };',
    'const isSame = (left: Node, right: Node): boolean => { return left.type === right.type; };',
    'const isLiteral = (node: Node): boolean => { log(node); return node.type === "Literal"; };',
  ],
});

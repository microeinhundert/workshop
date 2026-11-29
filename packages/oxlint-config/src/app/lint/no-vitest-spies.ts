import { HashSet, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/effect-source-scope.ts';
import { memberName } from '../../shared/lib/member-name.ts';

/**
 * The modules that export Vitest's mocking tools.
 */
const VITEST_SOURCES = HashSet.make('@effect/vitest', 'vite-plus/test', 'vitest');

/**
 * Names of the objects Vitest's mocking tools hang on.
 */
const VITEST_OBJECTS = HashSet.make('vi', 'vitest');

/**
 * Members of `vi` that create a spy or a stub, replace a global, or manage the mocks that were made.
 */
const VITEST_SPY_MEMBERS = HashSet.make('clearAllMocks', 'fn', 'mockObject', 'mocked', 'resetAllMocks', 'restoreAllMocks', 'spyOn', 'stubEnv', 'stubGlobal', 'unstubAllEnvs', 'unstubAllGlobals');

/**
 * Methods that only a Vitest mock has, whatever the variable holding it is called.
 */
const MOCK_METHODS = HashSet.make('mockClear', 'mockImplementation', 'mockImplementationOnce', 'mockRejectedValue', 'mockRejectedValueOnce', 'mockReset', 'mockResolvedValue', 'mockResolvedValueOnce', 'mockRestore', 'mockReturnValue', 'mockReturnValueOnce');

/**
 * Names Vitest exports for mocking: `vi`, the alias `vitest`, and the types of a mock.
 */
const MOCKING_EXPORTS = HashSet.make('Mock', 'MockInstance', 'Mocked', 'MockedFunction', 'MockedObject', 'vi', 'vitest');

/**
 * Whether a member read starts from `vi` or `vitest` and names one of the spy members.
 */
const isViSpyMember = (node: ESTree.MemberExpression): boolean => {
  const startsFromVitest = Option.exists(identifierName(node.object), (name) => {
    return HashSet.has(VITEST_OBJECTS, name);
  });

  return (
    startsFromVitest &&
    Option.exists(memberName(node), (name) => {
      return HashSet.has(VITEST_SPY_MEMBERS, name);
    })
  );
};

/**
 * Whether a node is a member expression read from the given object node.
 */
const isObjectOfMember = (parent: ESTree.Node, object: ESTree.Node): boolean => {
  return parent.type === 'MemberExpression' && parent.object === object;
};

/**
 * Whether a member read is the record of a mock's calls: `mock` followed by a further member, as in `spy.mock.calls`.
 */
const isMockRecord = (node: ESTree.MemberExpression): boolean => {
  return Option.contains(memberName(node), 'mock') && isObjectOfMember(node.parent, node);
};

/**
 * The name a specifier imports from its module.
 */
const importedName = (specifier: ESTree.ImportSpecifier): Option.Option<string> => {
  return Match.value(specifier.imported).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.orElse((literal) => {
      return Option.liftPredicate(literal.value, Predicate.isString);
    }),
  );
};

/**
 * Whether a specifier is imported from a Vitest module.
 */
const isFromVitest: Predicate.Predicate<ESTree.ImportSpecifier> = ({ parent }) => {
  return parent.type === 'ImportDeclaration' && HashSet.has(VITEST_SOURCES, parent.source.value);
};

/**
 * Whether a specifier imports one of Vitest's mocking exports.
 */
const isMockingExport: Predicate.Predicate<ESTree.ImportSpecifier> = (node) => {
  return Option.exists(importedName(node), (name) => {
    return HashSet.has(MOCKING_EXPORTS, name);
  });
};

/**
 * Whether a specifier imports one of Vitest's mocking exports from a Vitest module.
 */
const isMockingImport: Predicate.Predicate<ESTree.ImportSpecifier> = pipe(isFromVitest, Predicate.and(isMockingExport));

/**
 * The message a member read earns: a spy member of `vi`, a method or record only a mock has, or none for any other
 * member.
 */
const mockingMemberMessage = (node: ESTree.MemberExpression): Option.Option<'mockMethod' | 'vitestSpy'> => {
  if (isViSpyMember(node)) {
    return Option.some('vitestSpy');
  }

  const isMockMethod = Option.exists(memberName(node), (name) => {
    return HashSet.has(MOCK_METHODS, name);
  });

  if (isMockMethod || isMockRecord(node)) {
    return Option.some('mockMethod');
  }

  return Option.none();
};

/**
 * Bans Vitest's mocking in tests, however it is spelled: creating a spy or a stub through `vi`, the methods only a mock
 * has, the record of a mock's calls, and importing `vi` or a mock's type. A test double of a seam the code under test
 * exposes is Effect state (a scripted operation or a layer), and a foreign API is reached through a service or a plain
 * value; a spy patches state the test cannot see and resets it only through the test runner.
 */
export const noVitestSpies = defineRule({
  create: (context) => {
    return {
      ImportSpecifier: (node) => {
        if (!isMockingImport(node)) {
          return;
        }

        context.report({
          messageId: 'mockImport',
          node,
        });
      },
      MemberExpression: (node) => {
        const messageId = mockingMemberMessage(node);

        if (Option.isNone(messageId)) {
          return;
        }

        context.report({
          messageId: messageId.value,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Vitest spies, stubs and mocks; script a test double with Effect state or provide a layer.',
    },
    messages: {
      mockImport: 'Do not import Vitest’s mocking (`vi`, `MockInstance` and the like). Script a double as Effect state (`scriptedOperation`, `scriptedFetch`, `scriptedBucket`) or provide a layer.',
      mockMethod: 'This is the API of a Vitest mock. Script the double as Effect state (`answerNext`, `answerAlways`) and read its calls with `recordedCalls`.',
      vitestSpy: 'Do not spy or stub globals with Vitest. Script the double as Effect state (`scriptedOperation`, `scriptedFetch`, `scriptedBucket`) or provide a layer (`Layer.succeed(Service, …)`).',
    },
    type: 'problem',
  },
});

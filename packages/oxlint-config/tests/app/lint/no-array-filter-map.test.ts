import { noArrayFilterMap } from '#src/app/lint/no-array-filter-map.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'arrayFilterMap',
};

/**
 * The diagnostic each rejected Effect `Array` pipeline reports.
 */
const EFFECT_ERROR = {
  messageId: 'effectFilterMap',
};

ruleTester.run('house/no-array-filter-map', noArrayFilterMap, {
  invalid: [
    {
      code: '[].filter(active).map(email);',
      errors: [ERROR],
    },
    {
      code: '[].map(user => user.active ? user.email : undefined).filter(email => email !== undefined);',
      errors: [ERROR],
    },
    {
      code: 'const users = []; users.map(email).filter(Boolean);',
      errors: [ERROR],
    },
    {
      code: 'const users = []; const alias = users; alias.filter(active).map(email);',
      errors: [ERROR],
    },
    {
      code: 'function collect(users: User[]) { return users.filter(active).map(email); }',
      errors: [ERROR],
    },
    {
      code: 'function collect(users: readonly User[]) { return users.map(email).filter(present); }',
      errors: [ERROR],
    },
    {
      code: 'function collect(users: ReadonlyArray<User>) { return users.filter(active).map(email); }',
      errors: [ERROR],
    },
    {
      code: 'function collect(users: Array<User>) { return users.filter(active).map(email); }',
      errors: [ERROR],
    },
    {
      code: "const users = [] as const; users['filter'](active)['map'](email);",
      errors: [ERROR],
    },
    {
      code: 'const users = []; (users.filter(active)!).map(email);',
      errors: [ERROR],
    },
    {
      code: 'const users = []; users?.filter(active)?.map(email);',
      errors: [ERROR],
    },
    {
      code: 'const users = []; users.slice().filter(active).map(email);',
      errors: [ERROR],
    },
    {
      code: 'const users = []; users.filter(active).map(email).filter(Boolean);',
      errors: [ERROR, ERROR],
    },
    {
      code: "import { Array } from 'effect'; Array.fromIterable(nodes).filter(visible).map(label);",
      errors: [ERROR],
      name: 'the methods on the result of an Array function of Effect',
    },
    {
      code: "import { Array } from 'effect'; Array.map(Array.filter(users, active), email);",
      errors: [EFFECT_ERROR],
      name: 'the Effect data-first form',
    },
    {
      code: "import { Array as A } from 'effect'; A.filter(A.map(users, email), present);",
      errors: [EFFECT_ERROR],
      name: 'the Effect data-first form under another name',
    },
    {
      code: "import { Array, pipe } from 'effect'; pipe(users, Array.filter(active), Array.map(email));",
      errors: [EFFECT_ERROR],
      name: 'the Effect pipe form',
    },
    {
      code: "import { Array } from 'effect'; users.pipe(Array.map(email), Array.filter(present), Array.map(normalize));",
      errors: [EFFECT_ERROR, EFFECT_ERROR],
      name: 'the Effect pipe method form',
    },
    {
      code: 'Object.keys(record).filter(visible).map(label);',
      errors: [ERROR],
      name: 'the keys of a record',
    },
    {
      code: 'Object.entries(record).map(pair).filter(present);',
      errors: [ERROR],
      name: 'the entries of a record',
    },
    {
      code: 'const values = Object.values(record); values.filter(visible).map(label);',
      errors: [ERROR],
      name: 'the values of a record through a binding',
    },
    {
      code: 'Array.from(nodes).filter(visible).map(label);',
      errors: [ERROR],
      name: 'an array built from an iterable',
    },
    {
      code: "text.split(',').map(trim).filter(Boolean);",
      errors: [ERROR],
      name: 'the parts of a split string',
    },
  ],
  valid: [
    "import { Array, pipe } from 'effect'; pipe(users, Array.filter(active), Array.sort(order), Array.map(email));",
    "import { Array, pipe } from 'effect'; pipe(users, Array.map(email), Array.map(normalize));",
    "import { Array } from 'effect'; Array.map(Array.map(users, email), normalize);",
    "import { Array } from 'effect'; Array.filterMap(users, email);",
    'const Object = { keys: () => iterator }; Object.keys(record).filter(visible).map(label);',
    'const users = []; users.values().filter(active).map(email).toArray();',
    'const users = []; users.values().map(email).filter(Boolean).toArray();',
    'Iterator.from(users).filter(active).map(email).toArray();',
    'function collect(users: IteratorObject<User>) { return users.filter(active).map(email).toArray(); }',
    'const users = []; users.flatMap(user => user.active ? [user.email] : []);',
    'const users = []; users.map(email); users.filter(active);',
    'const users = []; users.map(email).map(normalize);',
    'const users = []; users.filter(active).filter(verified);',
    'const custom = { filter() { return this; }, map() {} }; custom.filter(active).map(email);',
    'function collect(unknownReceiver) { return unknownReceiver.filter(active).map(email); }',
    'const users = fetchUsers(); users.filter(active).map(email);',
    'const users = []; function collect(users) { return users.filter(active).map(email); }',
    'let users = []; users = iterator; users.filter(active).map(email);',
    'const users = []; users[method](active).map(email);',
    'const first = second; const second = first; first.filter(active).map(email);',
  ],
});

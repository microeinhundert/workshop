import { noThinWrapper } from '#src/app/lint/no-thin-wrapper.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports, for the callee it names.
 */
const forwardsTo = (callee: string) => {
  return {
    data: {
      callee,
    },
    messageId: 'thinWrapper',
  };
};

ruleTester.run('house/no-thin-wrapper', noThinWrapper, {
  invalid: [
    {
      code: 'const load = (id, mode) => fetchRow(id, mode);',
      errors: [forwardsTo('fetchRow')],
      name: 'an arrow with an expression body',
    },
    {
      code: 'export const load = (id) => { return fetchRow(id); };',
      errors: [forwardsTo('fetchRow')],
      name: 'an arrow whose block returns the call',
    },
    {
      code: 'const load = (id) => { fetchRow(id); };',
      errors: [forwardsTo('fetchRow')],
      name: 'an arrow whose block is the call statement',
    },
    {
      code: 'const load = function (id) { return fetchRow(id); };',
      errors: [forwardsTo('fetchRow')],
      name: 'a function expression bound to a constant',
    },
    {
      code: 'function load(id) { return fetchRow(id); }',
      errors: [forwardsTo('fetchRow')],
      name: 'a function declaration',
    },
    {
      code: 'export function load(id: string) { return rows.fetch(id); }',
      errors: [forwardsTo('rows.fetch')],
      name: 'a typed exported declaration forwarding to a member callee',
    },
    {
      code: 'const load = (...ids) => fetchRows(...ids);',
      errors: [forwardsTo('fetchRows')],
      name: 'a rest parameter forwarded as a spread',
    },
    {
      code: "import { Array } from 'effect'; const isList = (value) => Array.isArray(value);",
      errors: [forwardsTo('Array.isArray')],
      name: 'a member of an import',
    },
    {
      code: 'const page = (request) => render(request); const answer = page(first);',
      errors: [forwardsTo('render')],
      name: 'a function that is only called',
    },
    {
      code: 'const outer = () => { const load = (id) => fetchRow(id); return load(1); };',
      errors: [forwardsTo('fetchRow')],
      name: 'a wrapper in a nested scope',
    },
  ],
  valid: [
    {
      code: 'const rows = Array.map(ids, (id) => fetchRow(id));',
      name: 'an inline callback',
    },
    {
      code: 'const page = (request) => render(request); const route = build(page);',
      name: 'a function passed on as a callback',
    },
    {
      code: 'const load = <A>(id: A) => fetchRow<A>(id);',
      name: 'a function with type parameters',
    },
    {
      code: 'const isList = (node: Json): node is JsonList => Array.isArray(node);',
      name: 'a function with a type predicate as its return type',
    },
    {
      code: 'const load = (id: string): Row => fetchRow(id);',
      name: 'a function with a declared return type',
    },
    {
      code: 'const load = ({ id }) => fetchRow(id);',
      name: 'a destructured parameter',
    },
    {
      code: 'const load = (id = 1) => fetchRow(id);',
      name: 'a parameter with a default',
    },
    {
      code: 'const load = (id) => fetchRow(id, 1);',
      name: 'an added argument',
    },
    {
      code: 'const load = (id, mode) => fetchRow(id);',
      name: 'a dropped argument',
    },
    {
      code: 'const load = (id, mode) => fetchRow(mode, id);',
      name: 'reordered arguments',
    },
    {
      code: 'const load = (id) => fetchRow(String(id));',
      name: 'a transformed argument',
    },
    {
      code: 'const load = (rows, id) => rows.get(id);',
      name: 'a callee that is a member of a parameter',
    },
    {
      code: 'const load = (read, id) => read(id);',
      name: 'a callee that is a parameter',
    },
    {
      code: 'const load = (key, id) => rows[key](id);',
      name: 'a computed callee that reads a parameter',
    },
    {
      code: 'const load = (id) => new Row(id);',
      name: 'a constructor call',
    },
    {
      code: 'const load = () => fetchRow();',
      name: 'a function without parameters',
    },
    {
      code: 'const load = (id) => this.fetchRow(id);',
      name: 'a callee that is a member of this',
    },
    {
      code: 'const load = (id) => { log(id); return fetchRow(id); };',
      name: 'a block with two statements',
    },
    {
      code: 'const load = async (id) => fetchRow(id);',
      name: 'an async function',
    },
    {
      code: 'const rows = { load(id) { return fetchRow(id); } };',
      name: 'a method of an object literal',
    },
    {
      code: 'const rows = { load: (id) => fetchRow(id) };',
      name: 'a property of an object literal',
    },
    {
      code: 'class Rows { load(id) { return fetchRow(id); } }',
      name: 'a method of a class',
    },
    {
      code: 'const ROWS = new Map(); const load = (id) => ROWS.get(id);',
      name: 'a method of a table of the module',
    },
    {
      code: "import { WRITE_MARKER } from './marker.ts'; const mayWrite = (raw) => WRITE_MARKER.test(raw);",
      name: 'a method of an imported constant',
    },
    {
      code: 'const toList = (value) => Array.ensure<string>(value);',
      name: 'a call with type arguments',
    },
    {
      code: 'const PATTERN = /x/u; function matches(text) { return PATTERN.test(text); }',
      name: 'a method of a pattern of the module',
    },
    {
      code: 'let load = (id) => fetchRow(id);',
      name: 'a binding that is not constant',
    },
  ],
});

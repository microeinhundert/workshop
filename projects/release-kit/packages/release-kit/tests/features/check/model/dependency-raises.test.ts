import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { pipe, String } from 'effect';

import { raisesOnlyDependencies } from '#src/features/check/model/dependency-raises.ts';

/**
 * The widgets manifest before every change of the tables.
 */
const BEFORE = unindent`
  {
    "name": "@acme/widgets",
    "exports": { "import": "./a.mjs", "default": "./b.mjs" },
    "dependencies": { "bolts": "3.1.0", "nuts": "^1.0.0" },
    "devDependencies": { "tester": "npm:@acme/tester@8.4.0" },
    "optionalDependencies": { "glue": "2.0.0" },
    "peerDependencies": { "react": "^18.0.0" },
    "overrides": { "screws": "5.0.0" }
  }
`;

/**
 * The manifest with its first dependency raised, the change every refused one comes with.
 */
const RAISED = pipe(BEFORE, String.replace('"bolts": "3.1.0"', '"bolts": "3.2.0"'));

/**
 * A row of the table: what the manifest holds and what it is replaced with.
 */
interface ReplacedRow {
  readonly replaced: string;
  readonly title: string;
  readonly written: string;
}

describe('Dependency raises', () => {
  it.each<ReplacedRow>([
    { replaced: '"nuts": "^1.0.0"', title: 'another dependency', written: '"nuts": "^2.0.0"' },
    { replaced: '@acme/tester@8.4.0', title: 'a development dependency', written: '@acme/tester@8.5.0' },
    { replaced: '"glue": "2.0.0"', title: 'an optional dependency', written: '"glue": "2.0.1"' },
  ])('takes a manifest that raises a dependency and $title', ({ replaced, written }) => {
    assert.isTrue(raisesOnlyDependencies(BEFORE, RAISED));
    assert.isTrue(raisesOnlyDependencies(BEFORE, pipe(RAISED, String.replace(replaced, written))));
  });

  it.each<ReplacedRow>([
    { replaced: '"nuts": "^1.0.0"', title: 'adds one', written: '"nuts": "^1.0.0", "screws": "1.0.0"' },
    { replaced: ', "nuts": "^1.0.0"', title: 'removes one', written: '' },
    { replaced: '"nuts": "^1.0.0" },\n  "devDependencies": {', title: 'moves one to another field', written: '"nuts": "^1.0.0" },\n  "devDependencies": { "glue": "2.0.0",' },
    { replaced: '"nuts": "^1.0.0"', title: 'lowers one', written: '"nuts": "^0.9.0"' },
    { replaced: '"react": "^18.0.0"', title: 'raises a peer dependency', written: '"react": "^19.0.0"' },
    { replaced: '"screws": "5.0.0"', title: 'raises an override', written: '"screws": "5.1.0"' },
    { replaced: '"import": "./a.mjs", "default": "./b.mjs"', title: 'orders the conditions of its exports anew', written: '"default": "./b.mjs", "import": "./a.mjs"' },
    { replaced: '"overrides"', title: 'gains a field', written: '"sideEffects": false,\n  "overrides"' },
    { replaced: '"overrides"', title: 'no longer parses', written: '"overrides' },
  ])('refuses a manifest that raises a dependency and $title', ({ replaced, written }) => {
    const after = pipe(RAISED, String.replace(replaced, written));

    assert.notStrictEqual(after, RAISED);
    assert.isFalse(raisesOnlyDependencies(BEFORE, after));
  });

  it('refuses a manifest that raises nothing, did not parse before or is no object', () => {
    assert.isFalse(raisesOnlyDependencies(BEFORE, BEFORE));
    assert.isFalse(raisesOnlyDependencies('{ "dependencies": ', RAISED));
    assert.isFalse(raisesOnlyDependencies('["bolts"]', '["nuts"]'));
  });

  it('takes a value that is no range only where it stays the same', () => {
    assert.isTrue(raisesOnlyDependencies('{ "dependencies": { "bolts": "3.1.0", "nuts": null } }', '{ "dependencies": { "bolts": "3.2.0", "nuts": null } }'));
    assert.isFalse(raisesOnlyDependencies('{ "dependencies": { "bolts": "3.1.0", "nuts": 1 } }', '{ "dependencies": { "bolts": "3.2.0", "nuts": 2 } }'));
    assert.isFalse(raisesOnlyDependencies('{ "dependencies": ["3.1.0"] }', '{ "dependencies": ["3.2.0"] }'));
  });
});

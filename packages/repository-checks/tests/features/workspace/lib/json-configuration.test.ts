import { assert, describe, it } from '@effect/vitest';

import { inlineObjectLines } from '#src/features/workspace/lib/json-configuration.ts';

describe('JSON configuration', () => {
  it('accepts an object with each property on a line of its own, and an empty one', () => {
    assert.deepStrictEqual(inlineObjectLines('{\n  "servers": {\n    "docs": {\n      "args": ["-y", "docs"]\n    },\n    "none": {},\n    "blank": { }\n  }\n}\n'), []);
  });

  it('reports each line on which a property follows the brace that opens its object', () => {
    assert.deepStrictEqual(inlineObjectLines('{\n  "docs": { "command": "npx" },\n  "references": [{ "path": "./a" }, { "path": "./b" }],\n  "sentry": {\n    "env": {"CI": "1"}\n  }\n}\n'), [2, 3, 5]);
  });

  it('passes over a brace inside a string and inside a comment', () => {
    assert.deepStrictEqual(inlineObjectLines('{\n  // { "a": 1 }\n  /* { "a": 1 } */\n  "glob": "src/{ a,b }",\n  "quoted": "\\"{ a"\n}\n'), []);
  });

  it('accepts a comment behind the brace', () => {
    assert.deepStrictEqual(inlineObjectLines('{ // The servers.\n  "servers": { /* None yet. */\n  }\n}\n'), []);
  });
});

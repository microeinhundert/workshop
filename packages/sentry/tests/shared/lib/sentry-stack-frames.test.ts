import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { stackFramesOf } from '#src/shared/lib/sentry-stack-frames.ts';

/**
 * A V8 stack with a frame of the application, a dependency, the runtime and one without a location.
 */
const STACK = unindent`
  TypeError: x is undefined
      at handle (file:///app/src/handler.js:10:5)
      at async Object.fetch (/app/node_modules/framework/index.js:3:12)
      at node:internal/process/task_queues:95:5
      at <anonymous>
`;

describe('Stack frames', () => {
  it('reads the frames of a V8 stack, oldest first, marking library frames as not in the app', () => {
    assert.deepStrictEqual(stackFramesOf(STACK), [
      {
        colno: 5,
        filename: 'node:internal/process/task_queues',
        inApp: false,
        lineno: 95,
      },
      {
        colno: 12,
        filename: '/app/node_modules/framework/index.js',
        function: 'Object.fetch',
        inApp: false,
        lineno: 3,
      },
      {
        colno: 5,
        filename: 'file:///app/src/handler.js',
        function: 'handle',
        inApp: true,
        lineno: 10,
      },
    ]);
  });

  it('reads the frames of a Gecko or WebKit stack, which carries no message line', () => {
    const stack = unindent`
      render@https://widget.example/assets/app.js:12:7
      @https://widget.example/assets/app.js:3:1
    `;

    assert.deepStrictEqual(stackFramesOf(stack), [
      {
        colno: 1,
        filename: 'https://widget.example/assets/app.js',
        inApp: true,
        lineno: 3,
      },
      {
        colno: 7,
        filename: 'https://widget.example/assets/app.js',
        function: 'render',
        inApp: true,
        lineno: 12,
      },
    ]);
  });

  it('reads the message of a V8 stack as no frame, even where a line of it looks like a Gecko frame', () => {
    const stack = unindent`
      Error: no route for
      user@host.example:1:2
          at handle (app.js:10:5)
    `;

    assert.deepStrictEqual(stackFramesOf(stack), [
      {
        colno: 5,
        filename: 'app.js',
        function: 'handle',
        inApp: true,
        lineno: 10,
      },
    ]);
  });

  it('reads the frames Effect adds to a V8 stack for where a function was defined', () => {
    const stack = unindent`
      Error: a lamp burst
          at glow (definition) (file:///app/src/lamp.js:10:5)
    `;

    assert.deepStrictEqual(stackFramesOf(stack), [
      {
        colno: 5,
        filename: 'file:///app/src/lamp.js',
        function: 'glow (definition)',
        inApp: true,
        lineno: 10,
      },
    ]);
  });

  it('reads no frames from text that is no stack', () => {
    assert.deepStrictEqual(stackFramesOf('Error: nothing here'), []);
  });

  it('keeps the 50 frames nearest the throw', () => {
    const lines = Array.makeBy(60, (index) => {
      return `    at f${index} (app.js:${index + 1}:1)`;
    });

    const frames = stackFramesOf(Array.join(Array.prepend(lines, 'Error: deep'), '\n'));

    assert.strictEqual(frames.length, 50);
    assert.strictEqual(frames.at(-1)?.function, 'f0');
    assert.strictEqual(frames.at(0)?.function, 'f49');
  });
});

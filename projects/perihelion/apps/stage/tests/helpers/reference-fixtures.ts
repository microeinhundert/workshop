import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

/**
 * A stand-in for the vendored page, the module-scoped state and functions the hook uses beside a loop that, unless
 * paused, draws on: `show()` paints the page in a colour that encodes the view (red, 30 per index), the dust's airTime
 * (green) and the time (blue), each rounded, so a screenshot shows what the hook set. A fake `gl` stands in for WebGL.
 */
export const STAND_IN_PAGE = unindent`
  <!doctype html>
  <html>
    <head><style>html, body { margin: 0; height: 100%; }</style></head>
    <body>
      <nav><button></button><button></button><button></button><button></button><button></button><button></button><button></button><button></button><button></button></nav>
      <script type="module">
        let view = 0, yaw = 0.5, pitch = 0.25, time = 2.8, paused = false, zoom = 3;
        let hide = setTimeout(() => {}, 60000);
        const nav = document.querySelector('nav'), btn = [...nav.children];
        const C = { zoom: 3, updateProjectionMatrix() {} };
        const dustMat = { uniforms: { airTime: { value: 0 } } };
        const gl = { RGBA: 6408, UNSIGNED_BYTE: 5121, RENDERER: 7937, getExtension() { return null; }, getParameter() { return 'Stand-in renderer'; }, readPixels() {} };
        function show(t) {
          document.body.style.background = \`rgb(\${view * 30}, \${Math.round(dustMat.uniforms.airTime.value)}, \${Math.round(t)})\`;
        }
        function loop() {
          requestAnimationFrame(loop);
          if (!paused) { time = (time + 1) % 90; show(time); }
        }
        requestAnimationFrame(loop);
      </script>
    </body>
  </html>
`;

/**
 * A page whose module script fails before the hook runs.
 */
export const FAILING_PAGE = unindent`
  <!doctype html>
  <html><body><script type="module">throw new Error('the scene could not be built');</script></body></html>
`;

/**
 * The hook the workspace appends to the vendored page, as it is in `reference/hook.js`.
 */
const workspaceHook = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, '../../reference/hook.js'));
});

/**
 * A temporary stage project whose `reference/` holds the given page and the workspace's own hook.
 */
export const referenceStageRoot = Effect.fnUntraced(function* (page: string = STAND_IN_PAGE) {
  const hook = yield* workspaceHook;

  return yield* temporaryDirectory({
    'Perihelion.uproject': {
      FileVersion: 3,
    },
    'reference/hook.js': hook,
    'reference/Perihelion.html': page,
  });
});

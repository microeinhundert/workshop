import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Order, Path } from 'effect';

import { distRequires, requiredPackages } from '#src/shared/lib/dist-requires.ts';

layer(NodeServices.layer)('The packages a build requires', (it) => {
  it.effect('names a package a bundled CommonJS module requires, which an import check does not see', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(requiredPackages('const probe = __require("some-uninstalled-package");'), ['some-uninstalled-package']);
    });
  });

  it.effect('names the package of a scoped or deep specifier, once', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(requiredPackages('require("@scope/pkg/deep"); require("@scope/pkg"); __require("pkg/sub");'), ['@scope/pkg', 'pkg']);
    });
  });

  it.effect('leaves out Node builtins, relative paths and imports', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(requiredPackages('__require("node:fs"); require("./local"); import("x"); from "y";'), []);
    });
  });

  it.effect('reads the modules of the build and leaves out its declarations', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/chunk/inner.mjs': 'const a = __require("inner-package");\n',
        'dist/cli.d.mts': 'declare const a: typeof require("not-read");\n',
        'dist/cli.mjs': 'const a = __require("outer-package");\n',
      });

      const required = yield* distRequires(path.join(root, 'dist'));

      assert.deepStrictEqual(Array.sort(required, Order.String), ['inner-package', 'outer-package']);
    });
  });
});

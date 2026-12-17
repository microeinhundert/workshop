import { assert, describe, it } from '@effect/vitest';
import { Function, Option, Result, type Schema } from 'effect';

import { type AssetPathRule, folderOf, requireAssetPath, resolvePath } from '#src/shared/model/package-path.ts';

/**
 * A rule for a path declared in the manifest, relative to a folder, that must start with `./`.
 */
const RULE: AssetPathRule = {
  base: 'assets',
  file: 'plugin.json',
  label: 'logo',
  rootPrefix: true,
};

/**
 * The code a path fails with under a rule, or `ok` when it passes.
 */
const codeOf = (value: Schema.Json, rule: AssetPathRule = RULE) => {
  return Result.match(requireAssetPath(rule, value), {
    onFailure: (diagnostic) => {
      return diagnostic.code;
    },
    onSuccess: Function.constant('ok'),
  });
};

describe('package paths', () => {
  it('resolves paths, dropping dots and empty segments and climbing', () => {
    assert.deepStrictEqual(resolvePath('', './a//b/./c'), Option.some('a/b/c'));
    assert.deepStrictEqual(resolvePath('a/b', '../c.png'), Option.some('a/c.png'));
    assert.deepStrictEqual(resolvePath('', ''), Option.some(''));
  });

  it('resolves to none when the path leaves the package', () => {
    assert.deepStrictEqual(resolvePath('', '../x'), Option.none());
    assert.deepStrictEqual(resolvePath('a', '../../x'), Option.none());
  });

  it('gives the folder of a path and nothing for a root file', () => {
    assert.strictEqual(folderOf('a/b/c.md'), 'a/b');
    assert.strictEqual(folderOf('c.md'), '');
  });

  it('resolves an asset path inside the plugin', () => {
    assert.deepStrictEqual(requireAssetPath(RULE, './logo.png'), Result.succeed('assets/logo.png'));
  });

  it('refuses an asset path that is no string, empty or badly formed', () => {
    assert.strictEqual(codeOf(3), 'declared_asset_path_wrong_type');
    assert.strictEqual(codeOf(''), 'declared_asset_path_empty');
    assert.strictEqual(codeOf(' ./a.png'), 'declared_asset_path_has_outer_whitespace');
    assert.strictEqual(codeOf('./a\u0007.png'), 'declared_asset_path_has_control_character');
    assert.strictEqual(codeOf('/a.png'), 'declared_asset_path_unsafe');
    assert.strictEqual(codeOf('~/a.png'), 'declared_asset_path_unsafe');
    assert.strictEqual(codeOf('C:/a.png'), 'declared_asset_path_unsafe');
    assert.strictEqual(codeOf('.\\a.png'), 'declared_asset_path_unsafe');
  });

  it('requires the root prefix only where the rule does', () => {
    assert.strictEqual(codeOf('a.png'), 'branding_asset_path_missing_root_prefix');
    assert.strictEqual(
      codeOf('a.png', {
        ...RULE,
        rootPrefix: false,
      }),
      'ok',
    );
  });

  it('refuses an asset path that climbs out of the plugin', () => {
    assert.strictEqual(codeOf('./../../a.png'), 'declared_asset_path_outside_package');
  });

  it('names the label and file in a failure', () => {
    assert.deepStrictEqual(
      requireAssetPath(RULE, 3),
      Result.fail({
        code: 'declared_asset_path_wrong_type',
        file: 'plugin.json',
        message: 'logo must be a string',
        severity: 'error',
      }),
    );
  });
});

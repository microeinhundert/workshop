import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import type { PluginReport } from '#src/features/plugin/model/plugin-check.ts';
import { areAllValid, type CheckedPlugin, diagnosticLine, invalidMessage, isValid, jsonOutput, summaryLine, textOutput } from '#src/features/plugin/model/plugin-report.ts';
import { failure, warning } from '#src/shared/model/diagnostic.ts';

/**
 * A ChatGPT report with a name, a version, one of each component and the given diagnostics.
 */
const reportWith = (diagnostics: PluginReport['diagnostics']): PluginReport => {
  return {
    components: [
      {
        kind: 'skills',
        names: ['one'],
      },
      {
        kind: 'mcpServers',
        names: ['images', 'docs'],
      },
      {
        kind: 'apps',
        names: ['connector_x'],
      },
    ],
    diagnostics,
    name: Option.some('example'),
    platform: Option.some('chatgpt'),
    version: Option.some('1.0.0'),
  };
};

/**
 * A Claude Code report with every kind of component, one of them empty.
 */
const CLAUDE: PluginReport = {
  components: [
    {
      kind: 'skills',
      names: ['one'],
    },
    {
      kind: 'commands',
      names: ['hello', 'bye'],
    },
    {
      kind: 'agents',
      names: [],
    },
    {
      kind: 'hooks',
      names: ['PreToolUse'],
    },
    {
      kind: 'mcpServers',
      names: ['images'],
    },
    {
      kind: 'lspServers',
      names: ['ts'],
    },
    {
      kind: 'outputStyles',
      names: ['terse'],
    },
  ],
  diagnostics: [],
  name: Option.some('example'),
  platform: Option.some('claude'),
  version: Option.some('2.0.0'),
};

/**
 * A report of a plugin whose manifest could not be read.
 */
const NAMELESS: PluginReport = {
  components: [
    {
      kind: 'skills',
      names: ['one', 'two'],
    },
    {
      kind: 'apps',
      names: [],
    },
  ],
  diagnostics: [],
  name: Option.none(),
  platform: Option.none(),
  version: Option.none(),
};

/**
 * One error.
 */
const ERROR = failure('plugin_name_missing', 'plugin.json', 'name is required');

/**
 * One warning.
 */
const WARNING = warning('skill_file_ignored', '.', 'is ignored');

/**
 * A plugin checked from a folder.
 */
const checked = (report: PluginReport, folder = 'plugins/example'): CheckedPlugin => {
  return {
    folder,
    report,
  };
};

describe('plugin report', () => {
  it('lets warnings pass unless strict', () => {
    const report = reportWith([WARNING]);

    assert.isTrue(isValid(report, false));
    assert.isFalse(isValid(report, true));
    assert.isTrue(isValid(reportWith([]), true));
    assert.isFalse(isValid(reportWith([ERROR]), false));
  });

  it('judges every plugin', () => {
    assert.isTrue(areAllValid([checked(reportWith([])), checked(reportWith([WARNING]))], false));
    assert.isFalse(areAllValid([checked(reportWith([])), checked(reportWith([ERROR]))], false));
    assert.isTrue(areAllValid([], true));
  });

  it('joins the folder and the file of a diagnostic, trimming trailing slashes', () => {
    assert.strictEqual(diagnosticLine('plugins/example//', ERROR), 'error plugins/example/plugin.json: name is required [plugin_name_missing]');
  });

  it('names the folder alone for a whole-package diagnostic', () => {
    assert.strictEqual(diagnosticLine('plugins/example/', WARNING), 'warning plugins/example: is ignored [skill_file_ignored]');
  });

  it('lists what a valid plugin gives ChatGPT', () => {
    assert.strictEqual(summaryLine(checked(reportWith([])), false), 'chatgpt plugin example 1.0.0 is valid (skill one; MCP servers images, docs; app connector_x)');
  });

  it('lists the components of a Claude Code plugin by kind, leaving out the empty kinds', () => {
    assert.strictEqual(summaryLine(checked(CLAUDE), false), 'claude plugin example 2.0.0 is valid (skill one; commands hello, bye; hook PreToolUse; MCP server images; LSP server ts; output style terse)');
  });

  it('says a valid plugin gives no components when every kind is empty', () => {
    const empty: PluginReport = {
      ...CLAUDE,
      components: [
        {
          kind: 'skills',
          names: [],
        },
      ],
    };

    assert.strictEqual(summaryLine(checked(empty), false), 'claude plugin example 2.0.0 is valid (no components)');
  });

  it('names the plugin without a platform when none was recognised', () => {
    assert.strictEqual(
      summaryLine(
        checked(
          {
            ...NAMELESS,
            components: [],
          },
          'plugins/x',
        ),
        false,
      ),
      'plugin plugins/x is valid (no components)',
    );
  });

  it('counts the warnings of a valid plugin', () => {
    assert.strictEqual(summaryLine(checked(reportWith([WARNING])), false), 'chatgpt plugin example 1.0.0 is valid with 1 warning (skill one; MCP servers images, docs; app connector_x)');
    assert.strictEqual(summaryLine(checked(reportWith([WARNING, WARNING])), false), 'chatgpt plugin example 1.0.0 is valid with 2 warnings (skill one; MCP servers images, docs; app connector_x)');
  });

  it('counts the problems of an invalid plugin', () => {
    assert.strictEqual(summaryLine(checked(reportWith([ERROR, WARNING, WARNING])), false), 'chatgpt plugin example 1.0.0 is invalid (1 error, 2 warnings)');
  });

  it('is invalid under strict for a warning alone', () => {
    assert.strictEqual(summaryLine(checked(reportWith([WARNING])), true), 'chatgpt plugin example 1.0.0 is invalid (0 errors, 1 warning)');
  });

  it('names a plugin without a manifest by its folder', () => {
    assert.strictEqual(summaryLine(checked(NAMELESS, 'plugins/x'), false), 'plugin plugins/x is valid (skills one, two)');
  });

  it('prints a line per plugin and a line per diagnostic', () => {
    const output = textOutput([checked(reportWith([ERROR])), checked(NAMELESS, 'plugins/x')], false);

    assert.deepStrictEqual(output.stdout, ['chatgpt plugin example 1.0.0 is invalid (1 error, 0 warnings)', 'plugin plugins/x is valid (skills one, two)']);
    assert.deepStrictEqual(output.stderr, ['error plugins/example/plugin.json: name is required [plugin_name_missing]']);
  });

  it('reports each plugin in JSON with its folder and verdict', () => {
    const output = jsonOutput([checked(reportWith([WARNING])), checked(NAMELESS, 'plugins/x')], {
      strict: true,
      target: 'submission',
    });

    const verdicts = Array.map(output.plugins, (plugin) => {
      return [plugin.folder, plugin.valid];
    });

    assert.strictEqual(output.strict, true);
    assert.strictEqual(output.target, 'submission');
    assert.isFalse(output.valid);
    assert.deepStrictEqual(verdicts, [
      ['plugins/example', false],
      ['plugins/x', true],
    ]);
  });

  it('lists the platform and component groups of both platforms in JSON', () => {
    const output = jsonOutput([checked(reportWith([])), checked(CLAUDE, 'plugins/claude')], {
      strict: false,
      target: 'package',
    });

    assert.deepStrictEqual(
      Array.map(output.plugins, (plugin) => {
        return plugin.platform;
      }),
      [Option.some('chatgpt'), Option.some('claude')],
    );

    assert.deepStrictEqual(output.plugins[0]?.components, [
      {
        kind: 'skills',
        names: ['one'],
      },
      {
        kind: 'mcpServers',
        names: ['images', 'docs'],
      },
      {
        kind: 'apps',
        names: ['connector_x'],
      },
    ]);

    assert.deepStrictEqual(output.plugins[1]?.components[1], {
      kind: 'commands',
      names: ['hello', 'bye'],
    });
    assert.strictEqual(output.plugins[1]?.components.length, 7);
  });

  it('is valid in JSON when every plugin passes', () => {
    const output = jsonOutput([checked(reportWith([WARNING]))], {
      strict: false,
      target: 'package',
    });

    assert.isTrue(output.valid);
  });

  it('counts the invalid plugins of the checked ones', () => {
    assert.strictEqual(invalidMessage([checked(reportWith([ERROR])), checked(reportWith([]))], false), '1 of 2 plugins invalid');
    assert.strictEqual(invalidMessage([checked(reportWith([ERROR]))], false), '1 of 1 plugin invalid');
  });
});

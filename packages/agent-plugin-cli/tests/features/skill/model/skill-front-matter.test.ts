import { assert, describe, it } from '@effect/vitest';
import { Option, String } from 'effect';

import { checkFrontMatter, type SkillScope } from '#src/features/skill/model/skill-front-matter.ts';
import { codesOf, messagesOf } from '#tests/helpers/skill-check.ts';

/**
 * The skill the front matter tests check: `skills/example/SKILL.md`.
 */
const SCOPE: SkillScope = {
  conventions: 'enforced',
  file: 'skills/example/SKILL.md',
  folder: 'example',
};

/**
 * The same skill under a host that advises the conventions instead of enforcing them.
 */
const ADVISED: SkillScope = {
  ...SCOPE,
  conventions: 'advised',
};

/**
 * A `SKILL.md` with the given front matter lines and body.
 */
const skillText = (lines: string, body = '# Router\n') => {
  return `---\n${lines}\n---\n${body}`;
};

describe('checkFrontMatter', () => {
  it('accepts a name, a description and instructions', () => {
    const check = checkFrontMatter(SCOPE, skillText('name: example\ndescription: An example skill'));

    assert.deepStrictEqual(check.diagnostics, []);
    assert.deepStrictEqual(check.name, Option.some('example'));
  });

  it('accepts CRLF line endings, a multi-line description and a closing line at the end of the text', () => {
    const crlf = checkFrontMatter(SCOPE, '---\r\nname: example\r\ndescription: Fine\r\n---\r\n# Router\r\n');
    const multiline = checkFrontMatter(SCOPE, skillText('name: example\ndescription: |\n  First line\n  Second line'));
    const bare = checkFrontMatter(SCOPE, '---\nname: example\ndescription: Fine\n---');

    assert.deepStrictEqual(crlf.diagnostics, []);
    assert.deepStrictEqual(multiline.diagnostics, []);
    assert.deepStrictEqual(codesOf(bare.diagnostics), ['skill_body_empty']);
  });

  it('requires front matter at the start', () => {
    const check = checkFrontMatter(SCOPE, '# Router\n');

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_frontmatter_missing']);
    assert.deepStrictEqual(check.name, Option.none());
  });

  it('requires the front matter to close', () => {
    const check = checkFrontMatter(SCOPE, '---\nname: example\ndescription: Fine\n');

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_frontmatter_unclosed']);
  });

  it('refuses malformed YAML and says why', () => {
    const check = checkFrontMatter(SCOPE, skillText('name: [example'));

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_frontmatter_yaml_malformed']);
    assert.match(messagesOf(check.diagnostics), /must be valid YAML/u);
  });

  it('requires a mapping, not a list or a scalar', () => {
    const list = checkFrontMatter(SCOPE, skillText('- name\n- description'));
    const scalar = checkFrontMatter(SCOPE, skillText('example'));

    assert.deepStrictEqual(codesOf(list.diagnostics), ['skill_frontmatter_wrong_type']);
    assert.deepStrictEqual(codesOf(scalar.diagnostics), ['skill_frontmatter_wrong_type']);
  });

  it('requires a name and a description', () => {
    const check = checkFrontMatter(SCOPE, skillText('other: 1'));

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_name_missing', 'skill_description_missing']);
    assert.deepStrictEqual(check.name, Option.none());
  });

  it('refuses a name that is not lowercase words joined by hyphens', () => {
    const check = checkFrontMatter(SCOPE, skillText('name: Example_Skill\ndescription: Fine'));

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_name_format']);
    assert.deepStrictEqual(check.name, Option.none());
  });

  it('refuses a name or description over its length limit', () => {
    const name = checkFrontMatter(SCOPE, skillText(`name: ${String.repeat('a', 65)}\ndescription: Fine`));
    const description = checkFrontMatter(SCOPE, skillText(`name: example\ndescription: ${String.repeat('d', 1025)}`));
    const limits = checkFrontMatter(SCOPE, skillText(`name: example\ndescription: ${String.repeat('d', 1024)}`));

    assert.deepStrictEqual(codesOf(name.diagnostics), ['skill_name_too_long']);
    assert.deepStrictEqual(codesOf(description.diagnostics), ['skill_description_too_long']);
    assert.deepStrictEqual(limits.diagnostics, []);
  });

  it('refuses a name or description that is not a string, or blank', () => {
    const wrongType = checkFrontMatter(SCOPE, skillText('name: 5\ndescription: [a]'));
    const blank = checkFrontMatter(SCOPE, skillText('name: example\ndescription: "  "'));

    assert.deepStrictEqual(codesOf(wrongType.diagnostics), ['skill_name_wrong_type', 'skill_description_wrong_type']);
    assert.deepStrictEqual(codesOf(blank.diagnostics), ['skill_description_empty']);
  });

  it('refuses a name that is not the folder name and loads no skill under it', () => {
    const check = checkFrontMatter(SCOPE, skillText('name: other\ndescription: Fine'));

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_name_folder_mismatch']);
    assert.match(messagesOf(check.diagnostics), /example, not other/u);
    assert.deepStrictEqual(check.name, Option.none());
  });

  it('warns about a name that is not the folder name where the host advises and still returns it', () => {
    const check = checkFrontMatter(ADVISED, skillText('name: other\ndescription: Fine'));

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_name_folder_mismatch']);
    assert.strictEqual(check.diagnostics[0]?.severity, 'warning');
    assert.deepStrictEqual(check.name, Option.some('other'));
  });

  it('names a skill after its folder where the host advises and it declares no name', () => {
    const check = checkFrontMatter(ADVISED, skillText('description: Fine'));

    assert.deepStrictEqual(check.diagnostics, []);
    assert.deepStrictEqual(check.name, Option.some('example'));
  });

  it('refuses a skill without a name where the host enforces the conventions', () => {
    const check = checkFrontMatter(SCOPE, skillText('description: Fine'));

    assert.strictEqual(check.diagnostics[0]?.severity, 'error');
    assert.deepStrictEqual(check.name, Option.none());
  });

  it('requires instructions after the front matter', () => {
    const check = checkFrontMatter(SCOPE, skillText('name: example\ndescription: Fine', '  \n\n'));

    assert.deepStrictEqual(codesOf(check.diagnostics), ['skill_body_empty']);
  });
});

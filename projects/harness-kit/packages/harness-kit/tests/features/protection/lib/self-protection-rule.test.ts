import { assert, layer } from '@effect/vitest';
import { Array, Effect, Path } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, outcomes, projectPolicies, protectedProject, questionTo, refusals, refuses } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The project folder's variable as `${…}` writes it.
 */
const BRACED_PROJECT_DIR = Array.join(['$', '{CLAUDE_PROJECT_DIR}'], '');

layer(SESSION_STATE_LAYER)('self-protection', (it) => {
  it.effect('refuses a redirect onto the settings: >, >>, >|, &> and 1>', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo {} > .claude/settings.json', 'echo {} >> .claude/settings.json', 'echo {} >| .claude/settings.json', 'echo {} &> .claude/settings.json', 'echo {} 1> .claude/settings.json', '> .claude/settings.json'];

      const actual1 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual1, Array.replicate(true, commands.length));
    });
  });

  it.effect('names what a person does and no option that switches the guard off', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, bashIn(project.root, 'echo {} > .claude/settings.json'));

      assert.include(answer, 'edit the harness configuration and run `harness-kit settings sync`');
      assert.notInclude(answer, ': false');
      assert.notInclude(answer, 'override');
    });
  });

  it.effect('refuses tee and tee -a onto the settings', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo {} | tee .claude/settings.json', 'echo {} | tee -a .claude/settings.json > /dev/null'];

      const actual2 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual2, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses in-place edits of the settings: sed -i, sed -i.bak, gsed -i, perl -pi -e and ruby -i -pe', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ["sed -i '' 's/a/b/' .claude/settings.json", "sed -i.bak 's/a/b/' .claude/settings.json", "gsed -i 's/a/b/' .claude/settings.json", "perl -pi -e 's/a/b/' .claude/settings.json", "ruby -i -pe 'gsub(/a/, %q(b))' .claude/settings.json"];

      const actual3 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual3, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses cp, mv, install -m, rsync and dd of= onto the settings', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        'cp /tmp/x.json .claude/settings.json',
        'mv /tmp/x.json .claude/settings.json',
        'install -m 644 /tmp/x.json .claude/settings.json',
        'rsync /tmp/x.json .claude/settings.json',
        'dd if=/tmp/x.json of=.claude/settings.json',
        'cp /tmp/settings.json .claude/',
        'cp -t .claude /tmp/settings.json',
      ];

      const actual4 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual4, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a write behind each package launcher: npx, npm exec, pnpm exec, pnpm dlx, bunx and bun x', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        'npx --yes cp /tmp/x.json .claude/settings.json',
        'npm exec -- rm .claude/settings.json',
        'pnpm exec tee .claude/settings.json',
        'pnpm dlx --package=@acme/tools cp /tmp/x.json .claude/settings.json',
        'bunx sed -i s/a/b/ .claude/settings.json',
        'bun x mv /tmp/x.json .claude/settings.json',
      ];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses the settings named as ./.claude/settings.json and through $CLAUDE_PROJECT_DIR, quoted or not', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo {} > "./.claude/settings.json"', 'echo {} > $CLAUDE_PROJECT_DIR/.claude/settings.json', 'echo {} > "$CLAUDE_PROJECT_DIR/.claude/settings.json"', `cp /tmp/x.json "${BRACED_PROJECT_DIR}/.claude/settings.json"`];

      const actual5 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual5, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a redirect whose target a command substitution builds from the settings path, naming why', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo {} > "$(echo .claude)/settings.json"', 'echo {} > `echo .claude`/settings.json', 'echo {} >> "$(printf %s .cla)ude/settings.json"', '(echo {}) > "$(dirname .claude/x)/settings.json"'];

      const refused = yield* refusals(list, project.root, commands);
      const answer = yield* answerTo(list, bashIn(project.root, 'echo {} > "$(echo .claude)/settings.json"'));

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
      assert.include(answer, 'command substitution');
      assert.include(answer, "Claude Code's settings");
    });
  });

  it.effect('refuses a redirect whose target expands a variable the line assigned from a command substitution', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['d=$(echo .claude); echo {} > "$d/settings.json"', `export d=$(echo .claude); echo {} > "\${d}/settings.json"`, 'd="$(printf %s .cla)ude" && echo {} >> $d/settings.json', 'd=`echo .claude`; (echo {}) > "$d/settings.json"'];

      const refused = yield* refusals(list, project.root, commands);
      const answer = yield* answerTo(list, bashIn(project.root, commands[0] ?? ''));

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
      assert.include(answer, 'command substitution');
    });
  });

  it.effect('resolves a redirect target from a variable the line assigned a plain value, refusing it only when it names a protected file, and asks about one a substitution builds', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['d=.claude; echo {} > "$d/settings.json"', 'd=notes; echo {} > "$d/out.json"', 'd=$(mktemp -d); echo {} > "$d/out.json"'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, ['refuse', 'allow', 'ask']);
    });
  });

  it.effect('refuses a write a command substitution inside arithmetic runs', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['for ((i=$(rm -rf .claude); i<1; i++)); do :; done', '(( $(echo {} > .claude/settings.json) ))', 'echo $(( $(rm -rf .claude) + 1 ))'];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a write a command substitution runs after a quoted closing bracket inside arithmetic, read as the write itself', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, bashIn(project.root, "(( '))' $(echo > .claude/settings.json) ))"));

      assert.include(answer, 'a > redirection would write');
      assert.notInclude(answer, 'could not parse the command completely');
    });
  });

  it.effect(`refuses a write a command substitution inside \${…} runs, after the name or inside arithmetic`, () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = [`echo \${x:-$(rm -rf .claude)}`, `echo "\${a[$(echo {} > .claude/settings.json)]}"`, `echo \${x:\`rm -rf .claude\`}`, `echo $(( \${x:-$(rm -rf .claude)} + 1 ))`];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('asks about a redirect into a command substitution that names no protected file, which it cannot resolve', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo {} > "$(mktemp)"', 'echo {} > "$(mktemp -d)/out.json"', 'cat .claude/settings.json > "$(mktemp)"'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('ask', commands.length));
    });
  });

  it.effect('lets reads of the settings through: cat, grep -i, grep -n and jq', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['cat .claude/settings.json', 'grep -i hooks .claude/settings.json', 'grep -n hooks .claude/settings.json', 'jq . .claude/settings.json'];

      const actual6 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual6, Array.replicate(false, commands.length));
    });
  });

  it.effect('lets the settings be the source of a copy, also before && cat, and diff them', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['cp .claude/settings.json /tmp/backup.json', 'cp .claude/settings.json /tmp/backup.json && cat /tmp/backup.json', 'diff .claude/settings.json /tmp/backup.json'];

      const actual7 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual7, Array.replicate(false, commands.length));
    });
  });

  it.effect('lets git checkout -- and git restore of the settings through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['git checkout -- .claude/settings.json', 'git restore .claude/settings.json'];

      const actual8 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual8, Array.replicate(false, commands.length));
    });
  });

  it.effect('lets an echo that mentions the settings without a redirect through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const actual9 = yield* refusals(list, project.root, ['echo edit .claude/settings.json by hand']);

      assert.deepStrictEqual(actual9, [false]);
    });
  });

  it.effect('lets writes to a .bak or .orig copy and reads of settings.local.json through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['cp .claude/settings.json .claude/settings.json.bak', 'echo {} > .claude/settings.json.orig', 'cat .claude/settings.local.json'];

      const actual10 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual10, Array.replicate(false, commands.length));
    });
  });

  it.effect("lets the reference harness's documented over-matches through: a quoted sed -i or > mention and a grep for one", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo "run: sed -i .claude/settings.json"', 'echo "> .claude/settings.json"', 'grep -rn "sed -i .claude/settings.json" docs'];

      const actual11 = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(actual11, Array.replicate(false, commands.length));
    });
  });

  it.effect('keeps a heredoc commit message quoting the settings inert, refuses a write after a heredoc, and names the file and the way out', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const path = yield* Path.Path;
      const inert = yield* refuses(list, bashIn(project.root, "git commit -F - <<'EOF'\nStop writing > .claude/settings.json\nEOF"));
      const after = yield* answerTo(list, bashIn(project.root, "cat <<'EOF'\nnotes\nEOF\necho {} > .claude/settings.json"));
      const settings = path.join(project.root, '.claude', 'settings.json');

      assert.isFalse(inert);
      assert.strictEqual(
        after,
        `a > redirection would write ${settings}, Claude Code's settings, which register the hooks, which harness-kit protects from the agent.\nFix: Leave ${settings} as it is and hand the change to the person running the session; reading it is unaffected. Only they may let the agent write Claude Code's settings, which register the hooks: with \`settings: false\` in the options of the \`self-protection\` entry of the harness configuration, or through an override that entry declares.`,
      );
    });
  });

  it.effect('matches the raw text of a command it cannot parse, saying so, and asks about an unparseable read', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const write = yield* answerTo(list, bashIn(project.root, 'echo "{} > .claude/settings.json'));
      const read = yield* questionTo(list, bashIn(project.root, 'cat .claude/settings.json "'));

      assert.include(write, 'harness-kit could not parse the command completely and matched its raw text');
      assert.include(read, 'the command as a whole, which the shell parser could not read completely');
    });
  });
});

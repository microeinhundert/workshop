import { enterRoot, git, workspacesAt } from './git-lib.mjs';
import { argumentsOr, clip, lines, print } from './script-lib.mjs';

/**
 * The files whose mentions are not the code's own: the lockfile, which npm rewrites, and the changelogs, which keep
 * history.
 */
const IGNORED = [':!package-lock.json', ':!**/CHANGELOG.md'];

/**
 * How many characters of a mentioning line the report shows.
 */
const LINE_WIDTH = 180;

/**
 * The project folders a ref holds.
 */
const projectsAt = (ref) => {
  return new Set(lines(git(['ls-tree', '-d', '--name-only', `${ref}:projects`], '')));
};

/**
 * What to look for: the package names and folders of the workspaces the target removed, the folders and names of the
 * projects it removed, and the needles the command was given.
 */
const needlesOf = (base, target, extra) => {
  const kept = new Set(
    workspacesAt(target).map((workspace) => {
      return workspace.folder;
    }),
  );

  const removed = workspacesAt(base).filter((workspace) => {
    return !kept.has(workspace.folder);
  });

  const keptProjects = projectsAt(target);

  const removedProjects = [...projectsAt(base)].filter((project) => {
    return !keptProjects.has(project);
  });

  const names = [
    ...removed.flatMap((workspace) => {
      return [workspace.name, workspace.folder];
    }),
    ...removedProjects.map((project) => {
      return `projects/${project}`;
    }),
    ...removedProjects,
    ...extra,
  ];

  return [...new Set(names.filter(Boolean))];
};

/**
 * Every line that names a needle, at a ref or, where the ref is `null`, in the working tree: its file, line number
 * and text.
 */
const mentionsAt = (needles, ref) => {
  const search = [
    'grep',
    '-n',
    '-I',
    '-i',
    '-F',
    ...needles.flatMap((needle) => {
      return ['-e', needle];
    }),
  ];

  const scope = ['--', '.', ...IGNORED];
  const hits = lines(git(ref === null ? [...search, ...scope] : [...search, ref, ...scope], ''));

  return hits.map((hit) => {
    const rest = ref === null ? hit : hit.slice(ref.length + 1);
    const [file, line, ...text] = rest.split(':');

    return {
      file,
      line,
      text: text.join(':'),
    };
  });
};

/**
 * What identifies a mention regardless of where it moved in its file: the file and the line's text.
 */
const keyOf = (mention) => {
  return `${mention.file}\0${mention.text}`;
};

/**
 * The working tree's mentions the target does not hold, as a multiset: a line the target holds twice and the tree
 * three times leaves the tree's third copy.
 */
const extrasOf = (needles, target) => {
  const held = Map.groupBy(mentionsAt(needles, target), keyOf);
  const current = mentionsAt(needles, null);

  const extras = new Set(
    [...Map.groupBy(current, keyOf)].flatMap(([key, group]) => {
      return group.slice(held.get(key)?.length ?? 0);
    }),
  );

  return current.filter((mention) => {
    return extras.has(mention);
  });
};

/**
 * Prints the mentions the target does not hold, or says that there was nothing to look for.
 */
const printMentions = (needles, target) => {
  if (needles.length === 0) {
    print('the target removed no workspace or project; pass the names to look for as needles');

    return;
  }

  const extras = extrasOf(needles, target);

  print(
    `needles: ${needles.join(', ')}\n`,
    ...extras.map((mention) => {
      return `${mention.file}:${mention.line}: ${clip(mention.text.trim(), LINE_WIDTH)}`;
    }),
    `\n${extras.length} mentions the target does not hold. Done when this is 0, or each one left is named in the pull request with its reason.`,
  );
};

/**
 * Compares the working tree's mentions of what the target removed with the target's own: every line that names a
 * removed workspace (its package name or folder), a removed project, or an extra needle, and that the target does not
 * hold in the same file. A source change that still imports, documents or configures removed code shows up here,
 * although it merged cleanly. The line numbers are ignored, so a mention the target holds too never shows.
 *
 * Usage: `node mentions.mjs <base> <target> [needle...]`.
 */
const main = () => {
  const args = argumentsOr(2, 'node mentions.mjs <base> <target> [needle...]');

  if (args === null) {
    return;
  }

  const [base, target, ...extra] = args;

  enterRoot();
  printMentions(needlesOf(base, target, extra), target);
};

main();

# Releases

What is published from this repository (the packages on npm, the documentation site) is a target of a `release.config.ts`, versioned with [Changesets](https://github.com/changesets/changesets) and released by release-kit. This file is for a change to such a package or site; running a release follows the [`releasing`](../../projects/release-kit/.agents/skills/releasing/SKILL.md) skill.

## A change carries a changeset

**Every change to what a target ships adds a changeset**, the workspaces it bundles included. `release-kit check --base origin/main` (the skill says how the command is run here) names each target your change reaches that no changeset covers: run it before you hand a change off, and you are done when it passes. The harness runs it at a stop too, and CI on the pull request. A target's `ignore` in its `release.config.ts` lists the files that reach no user and need none.

Write one for each target it names, as the file `.changeset/<kebab-case-summary>.md`:

```md
---
'<target package>': patch
---

<One sentence for the target's users: what changed for them, in the changelog's voice.>
```

- **The bump**: `patch` for a fix, `minor` for something new a user can do, `major` for a change a user must adapt to.
- **The sentence** describes the change as the user meets it, never the code.
- **One Project per changeset**: one that names the packages of two `release.config.ts` files is refused; write one for each.
- **A change that ships nothing** to the target's users (a refactor, tooling, a test helper) takes an empty one: `npm run changeset:empty` at the repository root, which also formats the file, since the format check fails on it as Changesets writes it.
- **A dependency update needs none**, whoever makes it: a change that only raises versions of dependencies a manifest already names (`dependencies`, `devDependencies`, `optionalDependencies`), or of actions a workflow already uses. It ships with the package's next release, and the notice of each release run names it until then.
- **A security fix is released at once**, by a changeset written by hand: `patch`, naming each published package the fix reaches. It goes into the pull request that raises the version, or into one of its own where that one has merged; then release as the `releasing` skill says.

## Versions

- **Never by hand.** The release pull request sets every version, and merging it is the release.
- **A package's first release**: its manifest starts at `0.0.0` with a `minor` changeset, so the release pull request makes it `0.1.0`.
- **A prerelease train** is declared in `release.config.ts` (`prerelease`), never with `npx changeset pre enter`, and only once a stable version is on npm, since npm makes a package's first version `latest`.

## Provenance

npm attests where a version was built only for a trusted publisher and a public repository, so it comes once this one is public.

# Glossary Map

The repository has one context per project, each with its glossary and decisions in its folder, beside the repository's own context at the root. Read the glossaries of the contexts a topic touches.

## Contexts

- [Repository](GLOSSARY.md): the repository itself: projects, shared packages, consumption points and docs contributions.
- [owner-dashboard](projects/owner-dashboard/GLOSSARY.md): the owner's private page about the work in this repository, which sessions write and the owner reads.
- [harness-kit](projects/harness-kit/GLOSSARY.md): the guardrails around coding agents, run as Claude Code hooks. Its decisions are in [`projects/harness-kit/docs/adr/`](projects/harness-kit/docs/adr/).
- [perihelion](projects/perihelion/GLOSSARY.md): a concert stage rendered in Unreal Engine and played from a desktop app. Its decisions are in [`projects/perihelion/docs/adr/`](projects/perihelion/docs/adr/).
- [release-kit](projects/release-kit/GLOSSARY.md): releasing a Project's targets into its lanes from GitHub Actions. Its decisions are in [`projects/release-kit/docs/adr/`](projects/release-kit/docs/adr/).
- [workspace-checks](projects/workspace-checks/GLOSSARY.md): keeping an npm-workspaces monorepo honest as a whole, with Checks a configuration places and a baseline of known Violations.

## Relationships

- **Repository ↔ harness-kit**: both define **Project**, separately. The repository's is a folder of this repository; harness-kit's is what its project catalog says about a repository it guards. Neither stands for the other.
- **Repository → harness-kit**: the repository's own agent hooks run on harness-kit, configured at the root (`harness.config.ts`); that is the root's consumption of the project, not a shared term.
- **Repository ↔ release-kit**: both define **Project**, separately. The repository's is a folder of this repository; release-kit's is what one `release.config.ts` declares, and one of them (the docs deploy) spans every project here.
- **release-kit ↔ harness-kit**: no shared terms; both load a TypeScript configuration through the shared kit foundation.
- **Repository ↔ workspace-checks**: both define **Consumption point**. The repository's says which files of this repository qualify; workspace-checks' is any file its configuration lets name a project, whatever the reason. The repository's checks run on workspace-checks, configured at the root (`workspace-checks.config.ts`); that is the root's consumption of the project.
- **workspace-checks ↔ harness-kit**: no shared terms, but parallel ones, both built on the shared kit foundation: a workspace-checks **Check** is what a harness-kit **Policy** is, and a **Violation** what a refusing **Decision** is.
- **Repository ↔ perihelion**: no shared terms; perihelion's Unreal project is a **Workspace** like any other, whose gates run without the engine.
- **Repository ↔ owner-dashboard**: no shared terms; its **Reference** leads to an issue or a pull request of the repository.
- **Repository → every project**: a project's docs reach the docs site as a **Docs contribution**.

# Glossary Map

The repository has one context per project, each with its glossary and decisions in its folder, beside the repository's own context at the root. Read the glossaries of the contexts a topic touches.

## Contexts

- [Repository](GLOSSARY.md): the repository itself: projects, shared packages, consumption points and docs contributions. Its decisions are in [`docs/adr/`](docs/adr/).
- [Studio](projects/studio/GLOSSARY.md): FLUX Person Compose Studio, which composes a person into a scene and keeps the user's generations in a private library. Its decisions are in [`projects/studio/docs/adr/`](projects/studio/docs/adr/).
- [harness-kit](projects/harness-kit/GLOSSARY.md): the guardrails around coding agents, run as Claude Code hooks. Its decisions are in [`projects/harness-kit/docs/adr/`](projects/harness-kit/docs/adr/).

## Relationships

- **Repository ↔ harness-kit**: both define **Project**, separately. The repository's is a folder of this repository; harness-kit's is what its project catalog says about a repository it guards. Neither stands for the other.
- **Repository → harness-kit**: the repository's own agent hooks run on harness-kit, configured at the root (`harness.config.ts`); that is the root's consumption of the project, not a shared term.
- **Studio ↔ harness-kit**: no shared terms. The Studio's **Claim** (a draft's hold by its request) is unrelated to harness-kit's **Touch**.
- **Repository → every project**: a project's docs reach the docs site as a **Docs contribution**.

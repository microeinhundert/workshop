# agent-plugin-cli: agent instructions

Adds to the root `AGENTS.md`.

- **Layering**: the package is tagged `tooling` in Turborepo's boundaries: a plugin workspace (tagged `artifact`) takes it as a devDependency, and it names no project.
- **One core, one module per platform.** `src/features/plugin/` reads a plugin folder, picks its platform, runs the shared package rules and reports; it knows no platform. Each platform is a `Platform` value (`src/features/plugin/model/platform.ts`) in its own feature folder (`src/features/chatgpt/`, `src/features/claude/`), listed in `src/app/platforms.ts`. A rule both platforms share lives in `src/features/skill/` or `src/shared/`, and a platform-specific difference in it is a field of the value the platform passes in (as `SkillDialect` is), never a check of the platform's id. A new platform is a new feature folder and one entry in `PLATFORMS`.
- **The host is the oracle.** A rule states what the host does: ChatGPT's own codes where it has them, and for Claude Code what `claude plugin validate` and the plugin loader do. Before adding or changing a Claude Code rule, run `claude plugin validate` (with `--profile directory` for a submission rule) on a fixture that breaks it and match its severity. A rule the host does not enforce is a warning at most, and its message says what the host does instead.
- **What it checks**: the shape of a plugin, never what a skill makes the host do. A project that wants a skill's wording checked keeps that check in its own folder, as a test of its own or a manual check its `AGENTS.md` describes.
- **No project's names**: a rule that only one plugin needs takes its names from a flag (as `--catalog-skill` and `--catalog-tool` do), never from the code.
- **The README lists every code.** A new or renamed diagnostic code changes the code tables of `README.md` in the same change.

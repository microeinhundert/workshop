# Vendored agent resources

Official skills and rules copied verbatim from their maintainers. Do not edit them; refresh them from the source at a newer commit instead. Each skill directory carries its upstream license.

| Path                                       | Source                                                                                            | Revision                                   | License    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------- |
| `skills/effect-ts/`                        | [Effect-TS/skills](https://github.com/Effect-TS/skills) `skills/effect-ts`                          | `155c50c911f9c99c294ef8a4461981c5bbe6453e` | MIT        |
| `skills/remix/`                            | [remix-run/remix](https://github.com/remix-run/remix) `.agents/skills/remix` (tag `remix@3.2.0`)    | `4eb3c5e9bf1aaf95b32f082d73a0cbb8a84837cc` | MIT        |
| `skills/cloudflare/`                       | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/cloudflare`                       | `5108325ecceabc899c761e07aa617b09c02445ee` | Apache-2.0 |
| `skills/workers-best-practices/`           | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/workers-best-practices`           | `5108325ecceabc899c761e07aa617b09c02445ee` | Apache-2.0 |
| `skills/workers-development/`              | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/workers-development`              | `5108325ecceabc899c761e07aa617b09c02445ee` | Apache-2.0 |
| `skills/wrangler/`                         | [cloudflare/skills](https://github.com/cloudflare/skills) `skills/wrangler`                         | `5108325ecceabc899c761e07aa617b09c02445ee` | Apache-2.0 |
| `rules/cloudflare-workers.md`              | [cloudflare/skills](https://github.com/cloudflare/skills) `rules/workers.mdc`                       | `5108325ecceabc899c761e07aa617b09c02445ee` | Apache-2.0 |
| `skills/install-anti-slop/`                | [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) `skills/install-anti-slop`              | `13909c9e07590f5a85d93c62712259fe14a883f7` | MIT        |

Rules that ship inside installed packages are read in place, not copied: `node_modules/effect/AGENTS.md` and `ai-docs/`, `node_modules/@effect/vitest/AGENTS.md`, `node_modules/@effect/platform-node/AGENTS.md`, `node_modules/remix/INDEX.md` and `guides/`, and `node_modules/vite-plus/docs/` (whose agent section in `AGENTS.md` is maintained by `vp config --agent`).

---
'@microeinhundert/harness-kit': major
---

The `oxfmt` preset of `format-on-edit` runs only where your project configures oxfmt, in a `.oxfmtrc.json`, `.oxfmtrc.jsonc`, `oxfmt.config.ts` or `oxfmt.config.mts`. Until now it formatted a project that has none of them with oxfmt's defaults, which nobody chose. If you relied on that, run `npx oxfmt --init` and commit the `.oxfmtrc.json` it writes; until then edited files are left as they are. A Vite+ project exports the `fmt` block of its `vite.config.ts` from an `oxfmt.config.ts`, or runs `vp fmt` in place of the preset, as the migration guide shows, ["Give oxfmt a configuration file"](https://microeinhundert.com/harness-kit/docs/operate/migrating#give-oxfmt-a-configuration-file).

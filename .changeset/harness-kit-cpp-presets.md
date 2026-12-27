---
'@microeinhundert/harness-kit': minor
---

Two presets for C, C++ and Objective-C. `{ preset: 'clang-format' }` in `format-on-edit` formats each source and header the agent edits, where the folder holds a `.clang-format`. `{ preset: 'clang-tidy' }` in `lint-on-stop` checks the changed sources when the agent ends its turn, where the folder holds a `.clang-tidy`; a warning holds the turn as an error does, and a problem in a header that several sources report is shown once.

`linters` of `lint-on-stop` takes a `preset`, as `formatters` of `format-on-edit` does, and an entry may replace the preset's `glob` and `whenFile`. The presets reference lists the linters.

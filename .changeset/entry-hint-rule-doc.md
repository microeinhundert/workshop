---
'@microeinhundert/harness-kit': minor
---

Every Policy entry takes `hint` and `ruleDoc`: `hint` replaces the fix of every refusal and question the entry gives (the reason stays the kit's own), with `{command}`, `{path}` and `{branch}` filled from the call, and `ruleDoc` names a document after it. A Policy's own option (`hint`, `message`, `createHint`, `transitionHint`) still wins for its case, and `config check` rejects a placeholder no Policy fills. `tracker-fields` also takes `hints`, a fix text per missing field, and fills `{key}` in the entry's `hint`.

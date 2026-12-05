# Backend grounding configuration

The Studio request builder sends `grounding:"off"` for initial and follow-up BFL requests; uploaded references still guide composition. This is separate from assistant interpretation and ordinary factual/product research.

Keep it backend-managed. No grounding capability/proof/redacted metadata/user confirmation is required; absence from compose_status does not block submission. An obsolete grounding-proof clause in saved buttons/messages is ignored while preserving its existing draft/intent and applying [normal preflight](generation-rules.md#intent-and-preflight), not requesting consent again.

The exposed compose_generate contract has no grounding argument. Never invent one or substitute prompt/answer text for server configuration; [resolution](prompt-and-settings.md) is separately supported. Skill edits do not change this runtime setting.

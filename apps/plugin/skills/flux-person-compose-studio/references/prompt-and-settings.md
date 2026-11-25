# Output resolution

Prompt construction belongs to [FLUX caption rules](flux3-image-prompting.md); geometry to [measured boxes](bounding-box-edits.md); configuration to [grounding](grounding-configuration.md); provider/credential boundaries to [global invariants](../SKILL.md#global-invariants).

## Supported settings

New compositions default to **2k** with automatic source aspect ratio. Explicit OUTPUT resolution overrides it through `compose_update.resolution`, never prompt prose/answer details. Normalize 4K→`4k`, 1K→`1k`, 1.5K→`1.5k`, explicit 768-square tier→`768sq`, match original/source→`match_input`, default→`2k`. These six values are pixel-area classes, not guaranteed width/height; match_input remains subject to BFL source-size limits.

Unambiguous output requests need no extra stage. Unsupported 8K or mandatory exact dimensions need one [resolution clarification](choice-ui.md#clarification-kinds) with supported alternatives; never clamp/invent. A “4K” label on clothing/screens, camera description or image style is not output-resolution intent. Save/verify via [state reads](context-and-recovery.md#state-reads), include actual class in submission summary. Settings-only changes do not render; “render this version in 4K” requests one [revision](saved-work.md#revision-execution).

## Version inheritance

A child inherits selected VERSION's snapshotted resolution, not later mutable parent-draft settings; explicit new output request overrides child. A resolution-only render preserves the complete caption/layout and original-reference snapshots. Submitted jobs are immutable: deliver existing IDs under original settings, never reuse an ID or silently buy another job to apply a change. A distinct authorized version gets its own stable ID under [preflight](generation-rules.md#intent-and-preflight). History/job/result resolution is snapshot metadata, not actual dimensions; historical versions lacking it use the default `2k`.

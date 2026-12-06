# Output resolution

Prompt construction belongs to [FLUX caption rules](flux31-image-prompting.md); geometry to [measured boxes](bounding-box-edits.md); configuration to [grounding](grounding-configuration.md); provider/credential boundaries to [invariants](../SKILL.md#invariants).

## Supported settings

New compositions default to **2k** with automatic source aspect ratio. Explicit OUTPUT resolution overrides it through `compose_update.resolution`, never prompt prose/answer details. Normalize 4K→`4k`, 2K→`2k`, 1K→`1k`, an explicit megapixel count→`1MP`, `2MP`, `4MP`, `8MP`, `12MP` or `16MP`, 720p→`hd`, 1080p/Full HD→`fhd`, 1440p/QHD→`qhd`, 2160p/UHD→`uhd`, match original/source→`match_first_image`, let the model choose→`auto`, default→`2k`. `1k`/`2k`/`4k` and the megapixel values are pixel-area classes, not guaranteed width/height; `hd`/`fhd`/`qhd`/`uhd` are 1280x720/1920x1080/2560x1440/3840x2160 and also fix a 16:9 frame, so use them only when the user asks for that video size; `match_first_image` takes the scene's pixel count.

Unambiguous output requests need no extra stage. Unsupported 8K or mandatory exact dimensions need one [resolution clarification](choice-ui.md#clarification-kinds) with supported alternatives; never clamp/invent. A “4K” label on clothing/screens, camera description or image style is not output-resolution intent. Save/verify via [state reads](context-and-recovery.md#state-reads), include actual class in submission summary. Settings-only changes do not render; “render this version in 4K” requests one [revision](saved-work.md#revision-execution).

## Version inheritance

A child inherits selected VERSION's snapshotted resolution, not later mutable parent-draft settings; explicit new output request overrides child. A resolution-only render preserves the complete caption/layout and original-reference snapshots. Submitted jobs are immutable: deliver existing IDs under original settings, never reuse an ID or silently buy another job to apply a change. A distinct authorized version gets its own stable ID under [preflight](generation-rules.md#intent-and-preflight). History/job/result resolution is snapshot metadata, not actual dimensions; historical versions lacking it use the default `2k`.

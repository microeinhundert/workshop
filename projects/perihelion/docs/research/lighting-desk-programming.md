# How grandMA programs a rig: presets, MAtricks, phasers, recipes

Research for a software lighting stage (moving heads in named groups, laser banks, LED walls) that is to be programmed "as a lighting desk does". Sources are MA Lighting's online manuals, read on 2026-12-22. The current grandMA3 manual is 2.5; there is no 2.6 or 3.0 yet, since `…/grandMA3/2.6/HTML/presets.html` returns 404. Some pages in the 2.5 publication still carry the header "Version 2.4", and those are cited as such. grandMA2 citations are to manual 3.9. A forum post is marked **[forum]**. Anything worked out here and not stated by a source is marked **[inference]**. Anything recalled without a source is marked **[from memory, unverified]**.

## Summary

grandMA never programs a fixture value directly. The programmer works on a **selection**, an ordered set of fixtures placed on a 3D **selection grid**. A group stores the selection order and the grid, never values. Values come from **presets**. A preset is a labelled, pooled store of attribute values (and optionally timing, steps and MAtricks). Cues, other presets and recipes hold a **reference** to a preset, not a copy. Updating the preset therefore changes everything that references it. Deleting it hard-codes its values into the cues that used it.

**MAtricks** rearranges the selection's grid positions (block, group, wings, width, shift, shuffle, invert, per axis X/Y/Z). It also spreads ranges of fade, delay, speed and phase across those positions. Any value range (`At 0 Thru 100`) is spread over the MAtricks-transformed grid.

A **phaser** is a preset or cue with two or more steps. Steps are played in a loop at a speed in BPM. Each fixture's **phase** offset in degrees places it at a different point of the loop, and that offset is what turns one look into a chase, a wave or a fan. Phase is spread like any other range, so MAtricks wings and groups make mirrored and alternating chases.

A **recipe** keeps the ingredients (group, preset, MAtricks, timing, shape) as a reference and "cooks" them into values. The result can be recooked when a group or preset changes.

| Term (desk)                              | Precise meaning                                                                                                          | Range                                                                           | Example on fixtures 1–10 in a row                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Preset                                   | Labelled store of attribute values (abs/rel), optional fade/delay, steps, MAtricks; referenced, not copied               | Pools: one per feature group + All 1–5                                          | `At Preset 4.3` gives each of 1–10 a link to colour preset 3                        |
| Selective / Global / Universal           | Data valid for the stored fixtures / for every fixture of a stored fixture type / for any fixture that has the attribute | Mode per preset and per pool                                                    | Selective red stored on 1–5 does nothing on 6–10; universal red colours all ten     |
| Selection order                          | Order fixtures were selected = X grid position                                                                           | —                                                                               | `Fixture 1 Thru 10` → 1 at X0 … 10 at X9                                            |
| `At a Thru b`                            | Value range spread over grid positions                                                                                   | any attribute range                                                             | `At 0 Thru 100` → 0, 11.1, 22.2 … 100 [inference: linear, ends inclusive]           |
| MAtricks X                               | Sub-selects one grid position (Next/Prev)                                                                                | 0 = off, 1…n                                                                    | X=3 selects fixture 3                                                               |
| XBlock n                                 | n neighbours act as one position                                                                                         | integer                                                                         | XBlock 2 → {1,2}{3,4}…; `At 0 Thru 100` → 0,0,25,25,50,50,75,75,100,100 [inference] |
| XGroup n (MA3) / MAtricksGroups n (MA2)  | Fixture i goes to position (i mod n): interleave; range repeats every n                                                  | integer                                                                         | XGroup 2: X=1 → 1,3,5,7,9; range → 0,100,0,100…                                     |
| XWings n                                 | Split into n wings, alternate wings run backwards (mirror)                                                               | integer                                                                         | XWings 2: X=1 → 1 and 10; range → 0,25,50,75,100,100,75,50,25,0 [inference]         |
| XWidth n (MA3) / Interleave n (MA2)      | Wrap to a new Y row every n fixtures                                                                                     | integer                                                                         | XWidth 3: X=1 → 1,4,7,10                                                            |
| XShift k                                 | Shift grid positions by k (+ right)                                                                                      | signed integer                                                                  | [not documented in detail]                                                          |
| XShuffle s                               | Deterministic random reorder, seed s                                                                                     | 0 (off) … 32 767                                                                | same s + same count → same order                                                    |
| InvertX / InvertStyle                    | Reverse the range on X / which attributes invert (Pan, Tilt, PanTilt, All)                                               | toggle / enum                                                                   | InvertX: range → 100 … 0                                                            |
| Fade/Delay/Speed/Phase From–To (X, Y, Z) | MAtricks layers: spread timing, speed or phase over positions                                                            | seconds / BPM / degrees                                                         | Phase From X 0 To X 360 with XWings 2 → mirrored wave                               |
| Phaser step                              | One set of values. Width = % of a beat, Transition = % of width spent changing, Accel/Decel = curve                      | Width ≥ 0 % (e.g. 0, 100, 200); Transition 0–100 %; Accel/Decel e.g. −100…200 % | Step 1 red, step 2 blue, transition 0 → hard swap                                   |
| Speed / Measure                          | Loop rate in BPM, Hz or s per beat / beats per loop                                                                      | speed masters 0–225 BPM                                                         | Measure 4 at 120 BPM → 2 s loop                                                     |
| Phase                                    | Per-fixture offset in the loop                                                                                           | degrees                                                                         | calculator special "0 thru 360" → 0, 36 … 324 (not 360) [numbers inferred]          |
| Recipe line                              | Selection (group) + value (preset) + filter + MAtricks + timing/speed/phase (+ shape for phasers), cooked into values    | up to 10 nested levels                                                          | Group "Truss A" + Color 4.3 + XGroup 2 X 1                                          |

## 1. Presets

### What a preset is and holds

- A preset holds "attribute and timing values for a selection of fixtures". Cues, recipes and the programmer can reference it. Its purpose is to store "a labeled reference, rather than the actual value". The values can also be called into the programmer for busking. ([grandMA3 2.5, Presets][m3-presets])
- Contents a preset can hold, each shown by an icon in the pool ([m3-presets]):
  - absolute values, relative values, or both;
  - Fade and Delay timing;
  - multiple steps (a multistep or phaser preset);
  - MAtricks settings;
  - recipe lines;
  - an input filter;
  - a MAgic flag;
  - a Delay To Phase setting;
  - links to other presets (embedded).
- A timing-only preset cannot be stored or referenced in a cue. If one is called together with attribute values and stored, the timing is stored as individual timing without a reference. A preset holding attribute values and timing is stored with a reference. ([m3-presets])
- grandMA2 defines presets more briefly as "stored presettings of parameters" in Universal, Global or Selective form. ([grandMA2 3.9, What Are Presets][m2-presets])

### Pools

- There is one preset pool per feature group: Dimmer, Position, Gobo, Color, Beam, Focus, Control, Shaper and Video, plus any custom feature groups. Each has a default input filter that admits only that feature group's attributes.
- The five pools "All 1" to "All 5" have no filter.
- The "Dynamic" pool is not a pool of its own. It switches to the pool of the feature group selected in the encoder bar. ([m3-presets], [Preset Pools][m3-pools])
- Presets are addressed as `Preset <pool>.<number>`; for example, 21.x is the All 1 pool and 4.x is Color. ([Preset keyword][m3-kw-preset])
- Each pool has a default Preset Mode (S/G/U) that newly stored presets take unless the store options say otherwise. ([m3-pools])
- Recipes stored in a feature-group pool ignore the input filter and store all values. ([Recipes, page marked 2.4][m3-recipes])

### Universal, global and selective

grandMA3 2.5 definitions ([m3-presets], [Use Preset][m3-use]):

- **Selective (S)**: "valid for each fixture with active stored data". Only the stored fixtures can use it.
- **Global (G)**: one fixture per fixture type holds data valid for every fixture of that type. If fixtures of one type were stored with different values, the lowest fixture ID's values become the global data, and the others receive selective data. The preset then shows both G and S.
- **Universal (U)**: valid for "all fixtures that contain the stored attributes". It is stored from the first active fixture. Universal colour is translated through the colour engine, so a colour mixed on a 7-colour LED is reproduced as a similar colour on an RGBA fixture. ([Create New Presets][m3-create])
- A preset can hold any combination of the three. Its letters show its mode plus any data from a higher level, for example "UGS". ([m3-presets])
- **Store and update options** ([m3-presets], [Edit or Update Presets][m3-edit]):
  - Default respects the existing preset's or the pool's mode.
  - Force Global removes the selective data for those fixture types.
  - Force Universal removes selective and global data.
  - Update Mode "Original Content Only" updates existing attributes only; "Add New Content" also adds new attributes.
- **Where global data lives**: on a real fixture since grandMA3 1.6. When that fixture gets selective data or is deleted, the global data moves to the first (or next) patched fixture of the type. ([m3-create]; [Release notes 1.6][rn-16])
- Mixing universal and global data for the same fixture type triggers errors or warnings, and "using the preset can be unpredictable and should be avoided". ([m3-edit])
- **Calling a preset**:
  - The selected fixtures must have the stored attributes, and the preset's mode must make it valid for them.
  - The pool shows a green bar (valid for all selected fixtures), a yellow bar (valid for some) or a dimmed object (valid for none). ([m3-use], [m3-pools])
  - A mode can be forced for a single call. `At Preset 1.3 /Universal` lets fixture 7 use a selective preset stored without it. ([m3-use])
- grandMA2 3.9 has the same three types (U applies to all fixture types with the attributes, G to the corresponding fixture types, S to single fixtures). ([m2-presets])

### Reference, not copy

- Storing a preset in a cue stores "a reference to the preset … for the specific fixture attributes". At playback the cue "still looks in the preset". ([m3-use])
- The reference is per fixture, per attribute, per layer. Absolute and relative layers are handled separately ([m3-edit]):
  - Adding a relative value to a preset that cues use as absolute does not add it to those cues, and the reverse also holds.
  - **Recast** pushes added or removed attributes into the cues that use the preset.
  - Recast works only where the cue's link is in the absolute layer. ([Recast keyword][m3-kw-recast])
- Fade and Delay layers are linked to the absolute and relative layers. A later change to a preset's fade or delay shows in every cue that references its values. Fade/delay linked to an absolute value beats fade/delay linked to a relative value. ([m3-use])
- The phaser layers (Speed, Phase, Measure, Accel, Decel, Transition, Width) are linked to each other: "Adding one of these layers in a preset effectively adds all the phaser layers". ([m3-use])
- **Breaking the link on purpose**: Extract (`Extract Preset 4.3`, `Extract Selection`, `Extract Cue n`) puts the preset's values into the programmer with no link. `/Single` goes down one level of embedding at a time. ([m3-presets])
- **Steps that reference presets**: phaser steps can each reference a preset. Holding Step and tapping presets builds one step per tap. Step n plus a preset replaces the preset that step references. ([Phasers, page marked 2.4][m3-phaser])

### Update and delete

- **Update**: every cue, recipe and embedding preset that references the preset follows it at once, since they read the preset at playback.
- Two exceptions in grandMA3 2.5:
  - Attributes added to or removed from the preset need a **recast** to appear in or leave cues. ([m3-use], [m3-kw-recast])
  - "Recipe presets that reference the updated preset might need to be recooked … and cues might need to be recooked". ([m3-edit]) This conflicts with an older note; see section 4.
- **Delete, grandMA3**: "When presets are used in cues and later deleted, the preset values are transferred to the cue (hardcoded values in the cue)." ([m3-use])
- **Delete, grandMA2**: the link is removed and the actual values are shown in the sequence. "Oopsing" (undoing) the delete "will recover the preset but not the link". ([grandMA2 3.9, Delete Presets][m2-delete])
- **Not found**: what happens to embedded presets, recipes or phaser steps that reference a deleted preset. See "Not found or unverified".

### A preset applied to fixtures it holds no data for

- A selective preset is not valid for unstored fixtures. The call does nothing for them unless it is forced with `/Universal` or `/Global`. ([m3-use])
- A global preset gives a fixture with no selective data the global value of its fixture type. A universal preset gives any fixture with the attribute the universal value, translated through the colour engine for colour. ([m3-presets], [m3-create])
- A fixture lacking the stored attribute cannot use the preset. ([m3-use])
- The pool's yellow bar marks a preset that is valid only for part of the selection. ([m3-pools])
- **Not found**: what a cue shows for a fixture whose data is later removed from a referenced preset, for example after Force Universal or an update that drops it.

### Embedded presets

- A preset can link to another preset, the same way a cue does. This lets you build, for example, a universal preset, then a global preset built on it, then a selective preset built on that. The selective preset follows the global one without updating.
- If no new name is given, the name is referenced too, shown in square brackets.
- Long chains show a warning and "might not update correctly". The depth can be read with `ListReference`. ([m3-presets])
- To create one, call an existing preset into the programmer and store a new preset with the Embedded store option. ([m3-create])
- grandMA2 has the same feature as the "Allow Embedded" store option: "If you update one of the presets … the embedded preset will automatically be updated as well." ([grandMA2 3.9, Embedded Presets][m2-embedded])

### MAgic presets (ranges through points)

- A MAgic preset stores 2 to 5 points per grid axis, for example blue, magenta and yellow on three fixtures, flagged MAgic in the preset settings.
- Calling it on any selection interpolates between the points across the selection's grid. The results go into the programmer as **hard values with no reference**. The only way to keep a reference is to use the MAgic preset inside a recipe.
- It must be stored selectively. The stored fixtures need distinct grid positions, ideally starting at 0 and adjacent. ([m3-presets], [m3-create], [m3-use])
- MA's own example uses a MAgic preset to make a blue-to-yellow range pass through magenta rather than white. ([m3-create])

## 2. Selection and MAtricks

### Selection order and the selection grid

- Every fixture in a selection has a position in a 3D **selection grid**. The grid sets "the spatial relationships between fixtures for use with MAtricks, phasers, selection order, and effects". It is not the fixture's location in the 3D viewer. ([Selection Grid][m3-grid])
- **Move Grid Cursor** decides where the next selected fixtures go. Append X, the default when storing into a group, puts them at the next free X cell. New Line puts them at X=0 of the next row, and None leaves the cursor where it is. ([m3-grid]; [Create Groups][m3-group-create]; [Release notes 2.0][rn-20])
- A **group** stores "the fixture selection, the grid information, and the fixtures' selection order (this is also a grid)". It stores no values. Cues and presets do not reference groups; recipes can. ([m3-group-create], [Groups][m3-group])
- Fixtures selected through a preset with no stored grid position are selected "in numerical order". ([m3-pools])
- Grid tools reorder explicitly. They include Linearize Numerical (by fixture ID), Linearize Left-to-Right or Top-to-Bottom, Remove Gaps, Transpose, Rotate, Flip, Make Symmetrical and Use MAtricks Positions. ([Selection Grid Tool Bar][m3-grid-tools])
- That typing `Fixture 10 Thru 1` or `Fixture 1 + 5 + 3` places the fixtures in exactly that order is **[from memory, unverified]**. The manual says only that selection order is a grid and that Append X places later selections after earlier ones.
- MAtricks X, Y and Z are "relative to the entire range of selected fixtures", so a grid that does not start at 0/0/0 still steps correctly. ([m3-grid], [rn-20])
- Each user profile has two selections (Selection 1 and 2), each with its own MAtricks. ([MAtricks and Shuffle][m3-matricks])

### MAtricks properties (grandMA3 2.5)

The MAtricks window groups its properties by axis (X red, Y blue, Z green). ([m3-matricks]) The command form is `Set Selection MAtricks "<Property>" <value>`. ([MAtricks keyword][m3-kw-matricks])

- **Grid**: X, Y, Z, Block, Group, Wings, Width.
- **Layers**: Fade, Delay, Speed and Phase, each with From and To.
- **Shuffle**: Shuffle and Shift.
- The keyword page lists X/Y/Z, XBlock…ZBlock, XGroup…, XWings…, XWidth…, XShuffle… and XShift…. Layer properties use the same form, for example `"SpeedFromX" "Hz 10"`.

Each property below is defined as the manual defines it, with its documented example on ten fixtures selected 1–10 with no grid information (so all on X):

- **X (Next/Prev)**: selects one grid position. Next is X+1 and Prev is X−1. Set turns MAtricks off and back on without resetting it. ([m3-matricks])
- **XBlock n**: "creates blocks of fixtures of the specified size", which are treated "as one fixture".
  - XBlock 2 leaves five boxes in the grid, and X=1 lights fixtures 1 and 2.
  - XBlock 5 leaves two boxes. ([Blocks][m3-block])
- **XGroup n**: separates the selection into n groups and "alternates through the selection, putting fixtures into each group". The first fixture goes to group 1, the second to group 2, the third back to group 1, and so on.
  - XGroup 2 leaves two boxes, and X=1 lights 1, 3, 5, 7 and 9. ([Groups][m3-mgroup])
- **XWings n**: "separate the selection into the number of wings set and select devices from each wing from opposite directions".
  - XWings 2 with X=1 lights "each end of the selection", fixtures 1 and 10. Next moves inwards (2 and 9, and so on). ([Wings][m3-wings])
- **XWidth n**: looks like Group but moves fixtures onto the next axis, wrapping to a new Y row every n.
  - XWidth 3 with X=1 lights the first column. X=2, Y=1 lights fixture 2.
  - Storing a group while Width is active stores the resulting grid. ([Widths][m3-width])
- **XShift k**: shifts the selection within the grid positions. Positive values shift right on X, down on Y and to the front on Z. ([m3-matricks])
- **XShuffle s**: randomises the selection order.
  - s runs from 0 (none) to 32 767. The same s on the same number of fixtures gives the same order.
  - ShuffleMode decides how axes interact. Linked keeps fixtures at the same position on the shuffled axis together. Unlinked shuffles parallel lines independently. Auto behaves as Linked on one axis and Unlinked on two or three.
  - Resetting the MAtricks restores the original order. ([m3-matricks], [Shuffle][m3-shuffle])
- **Invert**:
  - InvertStyle chooses which attributes the invert applies to: Pan, Tilt, Pan and Tilt, or All.
  - InvertX, Y and Z invert "the overall invert of the current individual inverts" per axis.
  - Each grid property can also be inverted on its own; the recipe columns are X/Y/Z Inv B, Inv G and Inv W.
  - Invert applies "when turning the encoder or applying a range of values". With Align, the alignment still follows the grid but the values are inverted. ([m3-matricks], [Recipe Editor, page marked 2.4][m3-recipe-sheet])
- **Transform = Mirror** (added in 1.8): mirrors values according to Blocks, Groups and Wings, for symmetrical position looks. Setting it switches InvertStyle to Pan. ([Transform, page marked 2.4][m3-transform]; [Release notes 1.8][rn-18])
  - The values are changed into hard values. Storing them straight into a cue drops the preset reference unless the Transform is stored in the preset together with the MAtricks.
  - With one step, the values are mirrored. Once any attribute has two or more steps, only the multistep phasers are mirrored.
- **Odd counts with wings**: with an odd number of fixtures and XWings 2, "the center fixture will be marked as edge fixture". An edge fixture "does not follow all values … to keep the symmetry". In a mirrored circle it only tilts and does not pan. ([m3-transform]; [rn-18]) How a plain value range falls on the centre fixture is not documented. With 11 fixtures it would most plausibly be 0, 20, 40, 60, 80, 100, 80, 60, 40, 20, 0 **[inference, unverified]**.
- **Align Range (Rx, Ry, Rz)**: decides whether a range is aligned across the whole selection (off) or separately per row or column on that axis (on). For example, `At 0 Thru 100` with Rx on runs 0→100 in each row. ([m3-grid]; [rn-20])
- **Layers (Fade/Delay/Speed/Phase From–To, per axis)**: spread timing, phaser speed or phase across the MAtricks positions.
  - The speed readout follows the user profile (Hz, BPM or Seconds). Since 2.0 the command respects that readout. ([m3-matricks]; [2.0 page][m3v20-matricks])
  - The PhaseTo calculator has shortcut buttons for 90°, 180°, 270° and 360°. ([rn-18])
  - In recipes since 2.4, From/To pairs became single range cells such as Speed X `60 Thru 90` and Phase X. ([Release notes 2.4 changes][rn-24c], [m3-recipe-sheet])
- **Speed Master (in MAtricks)**: a speed master that overrides the MAtricks speed values. "No Master" shields the recipe from a master set higher up. ([m3-matricks])
- **Store and recall**: MAtricks objects live in the MAtricks pool (`Store MAtricks n`, `Call MAtricks n`). They can be stored inside presets, where the store option MAtricks controls it, and referenced from recipe lines. ([m3-matricks], [m3-presets])

**The same terms in grandMA2 (manual 3.9):**

- **Interleave n** wraps the selection "onto a new row for every n'th fixture, creating a virtual array". This is grandMA3's XWidth. `MAtricksInterleave 1.2` selects the first column of a two-wide array, the odd fixtures. ([MAtricksInterleave][m2-kw-interleave])
- **Blocks n** treats n fixtures "as one block when aligning or sub selecting". `MAtricksBlocks 2.3` sets X and Y block sizes, and Y works only with Interleave. ([MAtricksBlocks][m2-kw-blocks], [Blocks][m2-blocks])
- **Groups n** limits "the distribution of aligned values … to n fixtures, for then to be repeated". It is a **group size**, while grandMA3's XGroup is a **number of groups**. Both put fixture i at position (i mod n), so the numbers agree **[inference]**.
  - Documented examples: `MAtricksGroups 4` then `At 0 Thru 100` gives a fan inside each four-fixture group. `At 10 Thru 100` with Align Group X 4 gives "a fan function culminating in every fourth fixture". ([MAtricksGroups][m2-kw-groups], [MAtricks Groups][m2-groups], [MAtricks Toolbar][m2-toolbar])
- **Wings n**: the selection "is splitted in x parts and each part is mirroring the previous part". With three wings, the right wing mirrors the middle one. ([MAtricksWings][m2-kw-wings], [MAtricks Wings][m2-wings])
  - **Wingstyle** (None, Pan, Tilt, PanTilt, X, Y, Z, XY) chooses which attributes the wing mirrors. ([m2-toolbar])
  - A pan fan needs inverted rather than equal values at the two ends. On grandMA2 a negative wing value (−2) gives that. **[forum, 2012]** ([forum 32579][f-ma2-wing])
- **MAtricksFilter** OddID/EvenID filters on the last digit of the fixture ID, not on selection position. ([MAtricksFilter][m2-kw-filter])
- Y-axis settings in grandMA2 work only once Interleave is applied. ([m2-toolbar])

### How the properties combine, and in what order

- **Not documented.** No grandMA3 or grandMA2 page states the order in which Block, Group, Wings, Width, Shift and Shuffle transform the grid.
  - The grandMA3 window and recipe columns list them as Block, Group, Wings, Width, then Shuffle and Shift.
  - The 2.0 "MAtricks Transformation" display setting shows the transformed grid.
  - "Use MAtricks Positions and Reset MAtricks" turns the transformed coordinates into real grid positions. ([m3-matricks], [m3-recipe-sheet], [m3-grid-tools], [rn-20])
- The only documented ordering is for calling a preset that contains MAtricks: "MAtricks Grid settings → Preset values → MAtricks Layer settings". ([Release notes 1.7][rn-17])
- If an absolute and a relative preset are called together and both hold MAtricks, the absolute preset's MAtricks are the base, and the relative preset fills only missing settings. ([Release notes 1.9][rn-19])
- In cue recipes, the MAtricks columns "only take effect when there is ranged data from, for instance, a MAgic preset or a timing range". ([Cue Recipes, page marked 2.4][m3-cue-recipe])

### Spreading a range of values across a selection

- **Ranges with Thru**: `At a Thru b` spreads a value range over the selection's grid order, and multi-point ranges work too (`At 75 Thru 10 Thru 75`). ([Align][m3-align])
  - The grandMA2 manual shows ranges following Groups and Interleave. ([m2-groups])
  - The spacing is linear with both ends inclusive **[inference]**: on ten fixtures `At 0 Thru 100` gives 0, 11.1 … 100.
- **Phase is a circle**: the calculator special "0 thru 360" does not assign 0…360 literally, "because the phase value is defined as a degree on a circle". Otherwise the first and last fixture would coincide. ([Quick Start Guide, Phasers][m3-qsg-phaser])
  - The exact values are not printed. 0, 36 … 324 on ten fixtures is **[inference]**.
  - Whether a typed `At Phase 0 Thru 360` behaves the same is **not stated**. The keyword page gives that command as an example. ([Phase keyword][m3-kw-phase])
- **Align modes (encoder)**:
  - Off (all equal); `/` fans; `<` increases from the first fixture; `>` from the last; `><` "at the center"; `<>` toward the ends.
  - The `<>` text on the 2.5 page is garbled: its step list says to select `><`.
  - Align Transition is Linear (default, equal spacing), Sinus, Slow or Fast. XY Rotation runs from 0 to 360° in 5° steps.
  - "The selected order of the fixtures is important." ([m3-align], [Align keyword][m3-kw-align])
- **Stepped against blended**:
  - Blocks and Groups produce stepped spreads: whole blocks or interleaved groups share a value.
  - Thru ranges, Align and MAgic presets produce blended spreads between points.
  - A stepped spread inside a phaser comes from Transition 0 % (snap) or Adaptive Width. See section 3.
  - The manual does not use the words "stepped" or "blended"; this split is **[inference]** from the definitions above.

## 3. Phasers (grandMA3) and effects (grandMA2)

### What a phaser is

- "Phasers change the output for attributes using a set of information in two or more steps." A static cue or preset has one step. Adding steps makes a phaser, also called a multistep object.
  - Example from the manual: step 1 dimmer 100 %, step 2 dimmer 0 %, everything else default. The result is a smooth repeating 100→0→100 fade. ([m3-phaser])
- **Step value layers**: absolute and/or relative values, stored and played separately. Relative steps add to whatever absolute value lies underneath. For example, a relative circle preset combined with an absolute "Center" position preset gives a circle around centre. ([m3-phaser], [Circle Around a Position, page marked 2.4][m3-circle-preset])
- **Per-step layers**:
  - **Width**: time from the start of a step to the start of the next, as a % of one beat. 100 % = one beat, 0 % = instant, 200 % = two beats.
  - **Transition**: the % of the step's width spent changing value, from 0 to 100 %. The value holds for the rest of the step. Transition 0 gives a snap. `At Transition 0 + Width 50` makes a PWM-style flash. ([Width keyword][m3-kw-width])
  - **Accel / Decel**: how abruptly a change leaves the step or arrives at it. Examples run from −100 % to 200 %. 0 % is linear and −100 % on both is close to a sine.
  - **Spline**: Proportional (P) scales the curve with the value difference; Free (F) makes it absolute.
  - Sources: [m3-phaser], [Phaser Editor, page marked 2.4][m3-phaser-editor].
- **Per-phaser layers** (one value per fixture attribute, shared by all steps) ([m3-phaser]):
  - **Speed**: shown as BPM, Hz (beats per second) or Seconds (seconds per beat). The default is 60 BPM, and at default width "Each beat is a single step". ([m3-qsg-phaser])
  - **SpeedMaster**: binds the attribute's speed to one of the speed masters. ([SpeedMaster keyword][m3-kw-speedmaster])
  - **Phase**: the offset in degrees for each fixture's attributes.
  - **Measure**: beats per loop. Measure 4 at 120 BPM repeats every 2 s. Knocking Measure in with no value sets it to the step count. MA advises keeping the sum of step widths equal to the measure. ([Measure keyword][m3-kw-measure])
- **Editor forms** (they set Transition, Accel and Decel): Rectangle, Sawtooth, Sine and Circle. ([m3-phaser-editor])
- **Editor speed tools**: ×/÷ factors, "Loop" (× number of steps) and "Fixture" (÷ number of selected fixtures). ([m3-phaser-editor])
- **Recipe curves** (2.4 and later): Linear, Ease In and Out, Ease Out, Ease In, Snap and Swing. **Shapes** are pooled step-curve templates, 22 predefined. ([m3-recipe-sheet], [Shapes][m3-shapes], [Release notes 2.4 features][rn-24f])
- **Playback options** (phaser recipes, 2.4 and later) ([m3-recipe-sheet], [rn-24f]):
  - **NShot**: number of cycles, with fractions allowed. 0.75 of a four-step phaser plays three steps. "Stay" keeps the final values.
  - **Direction**: Forward, Backward, or Alternate (1-2-3-2-1).
  - **Adaptive Measure**: measure = number of grid positions on the axis.
  - **Adaptive Width**: two-step phasers only. The first step's width is 1/positions, so 5 fixtures give 20 % and exactly one position is lit at a time.
  - **XY Rotation**: rotates the axis that Adaptive Measure and Adaptive Width apply to.
- **Stomp**: stops a phaser and resolves it to its last static output in step 1. With the programmer on step 1, calling a static preset on attributes running in a phaser stomps them automatically. ([m3-phaser], [Stomp keyword][m3-kw-stomp])

### Speed, speed masters and beat sync

- There are 16 speed masters, each ranging from 0 to 225 BPM. ([Speed Masters][m3-speedmasters])
  - SpeedScale multiplies or divides a master. LearnMode decides whether a tapped Learn respects that scale.
  - Speed master 16 is the **BPM master**, driven by audio. Moving its fader snaps to the nearest multiple of the detected BPM.
  - Masters can be assigned to sequences, cues, cue parts, attributes, presets, generators and phasers. Sharing one master syncs them.
  - Masters can be set by command: `Master 3.1 At BPM 42` (or Hz or Seconds). ([Master keyword][m3-kw-master])
- **Priority**:
  - A speed master on a cue part overrides the sequence's master.
  - Masters on attributes are "always synchronized to the speed master in the active cue or sequence".
  - If the same master is set on a sequence or cue part and on an attribute, storing removes it from the attribute. ([m3-speedmasters], [Sequence Sheet][m3-seq-sheet])
- **Beat sync**, added in 2.3 ([Release notes 2.3][rn-23]):
  - FastSync sets a phaser's start point at once.
  - ReSync moves it there gradually.
  - Learn does ReSync and LearnSpeed together.
  - To sync across sequences, give them the same speed master and apply these keywords to the master.
  - "Phasers with measures that can be divided by three cannot be synced with phasers containing measures that can be divided by two."

### Phase with MAtricks: chases, waves, fans

- Phase is a per-fixture range like any other. It can be set on the phaser's Phase layer (`At Phase 0 Thru 360`) or as the MAtricks layer Phase From/To. Either way it is spread over the MAtricks-transformed grid. ([m3-kw-phase], [m3-matricks])
  - The documented recipe example combines XWings 2 with Fade From X 1 To X 3. The move "start[s] from the center" only after InvertX is set, so a wings range by default starts at the outer fixtures. ([Recipe Presets][m3-preset-recipes])
- **grandMA2 effect equivalents** ([grandMA2 3.9, Use Predefined Effects][m2-effects-predef]):
  - **Groups**: "Phases are divided corresponding the number of groups", so the phase pattern repeats.
  - **Blocks**: "Fixtures next to each other execute the same phase".
  - **Wings**: "The Phase is applied starting outwards and moving inwards". In two-wing Pan effects one wing is inverted so the fixtures run towards each other.
- Resulting looks **[inference from these definitions]**:
  - Phase 0→360 over a row gives a travelling wave or chase.
  - With XWings 2 it gives a mirrored wave that meets in the centre, or starts from the centre with InvertX.
  - With XGroup 2 and a 0→180 spread, neighbours alternate.
  - With XBlock n, blocks of n move together.
- MA's administrator suggested a phase of "0 thru 360 thru 0" for a symmetrical look before Transform existed. **[forum, 2020]** ([forum 3954][f-ma3-wings])

### Storing and referencing a phaser

- Phaser values are stored as presets (multistep presets) or cues, like any other values.
- A phaser preset can itself reference presets in its steps, as in "red, white, blue" built by Step + presets. ([m3-presets], [m3-phaser], [Rainbow, page marked 2.4][m3-rainbow])
- A Phaser Recipe is a recipe with two or more steps, available since 2.4. ([rn-24f])
- **Delay To Phase**, a per-preset and per-cue-part setting:
  - On: each attribute's phase clock starts when its individual delay ends, so the stored phase offsets shift.
  - Off: all attributes are on one phase clock started by the trigger, and delayed attributes join it in sync. ([m3-presets], [m3-seq-sheet])

### Jumps, pauses and phase continuity

- **Sync, per cue part** ([m3-seq-sheet], [rn-23]):
  - With Sync enabled and a speed master set on the sequence or cue part, "The phaser is synced to the common timeline", so a Flash starts at a different point of the phase each time.
  - With Sync disabled, the phaser uses only the master's speed and "always begins at the starting point of the phase".
  - Sync also lines up fixtures that join a running phaser.
  - In the programmer, Sync is in the encoder bar and retriggers NShot phasers. ([m3-phaser], [m3-recipe-sheet])
- **Morph, per cue part**: "If the property is enabled and the phase of the fixtures changes from one cue to the next, they will stay on track and morph into their new phase value". Disabled, they "take the direct way". ([m3-seq-sheet])
- **Pause** halts "all running fades, delays, and phasers" of the executor, and Pause again resumes. `Pause Executor 201` is the documented command. ([Play Back Cues][m3-playback], [Pause keyword][m3-kw-pause]) The manual does not say whether a resumed phaser continues from the paused point or re-joins the timeline.
- Knocking a running phaser into the programmer keeps it in sync with the running output (2.3). ([rn-23])
- **Conclusion**: with Sync on and a speed master, phaser position is a function of the master's timeline. Without Sync, it restarts on each trigger. Behaviour on Goto or Go to a cue holding the same phaser, beyond Morph, is not documented.

### grandMA2 effect engine (where it explains a term)

- **Modes**: A (absolute between low and high), R (relative, adding low and high to the current value), S (selective, for linked fixtures), T (template, for any fixture with the attributes). ([Effects][m2-effects])
- **Editor columns** ([m2-effects-predef]):
  - QTY: None means template; Take Selection makes it selective.
  - Interleave: selective effects only.
  - Attrib and Mode (absolute or relative).
  - Form: 23 forms; custom forms are graphs with Linear, Spline or Step points. ([Create Effect Forms][m2-forms])
  - Rate: a speed factor, where "Rate 1 … corresponds to 60.0 BPM".
  - Speed in BPM, Hz or seconds.
  - Speed Group: links the effect to a speed or rate master. There are 15 speed masters including the BPM master, and 15 rate masters. ([Speed Masters][m2-speedmasters], [Rate Masters][m2-ratemasters])
  - Dir, Low Value and High Value. Low and High accept presets and Thru ranges. ([Effect Using Presets][m2-effects-presets])
  - Phase in degrees, "distributed among the number of fixtures".
  - Width: for PWM, 20 % gives 20 % high and 80 % low. It is not applied to the Chase form.
  - Attack and Decay: fade-in and fade-out shaping for Random, PWM and Chase.
  - Groups, Blocks and Wings (see above), and Single Shot.
- **Effect layers** in the sheets: Form, Speed, Speed Group, Low, High, Phase (0–360°), Width, Fade, Delay, Attack, Decay and ID. ([Layers in Sheets][m2-layers])
- **SyncEffects** "starts all running effects synchronous". ([SyncEffects][m2-kw-sync])

## 4. Recipes (grandMA3)

### What a recipe line holds

A recipe is "one or more lines" describing a selection, values, MAtricks, filter, individual fade, delay, speed and phase. It cooks values into a cue part, a preset or the programmer. ([m3-recipes], [m3-cue-recipe]) The Recipe Editor columns as of 2.5 ([m3-recipe-sheet]):

- **Name** (red if the line cannot be cooked), **Part**, **Step** (automatic), **Tags**, **Enabled**, **Lock**.
- **Selection**: a group, `<From Value>` (all fixtures of the referenced preset), or a taken selection. **Selection Mode** is Normal (values pass down to subfixtures) or Strict.
- **Values**: a preset reference or a hard value. It can link to another phaser recipe. It turns orange if only part of the selection can use it and red if none can.
- **Filter**: a filter or world.
- **Shape** (phaser recipes): manual values beat the shape's values.
- **Value Source** columns: Attribute, Absolute and Relative value, Curve, and Trans, Width, Accel and Decel per X/Y/Z (values or ranges). Also Link Steps.
- **Speed X/Y/Z** (a single value or a range such as `60 Thru 90`), **Speed Master** (overrides speed), **Phase X/Y/Z** (a value or range), **Measure**, **NShot**, **Direction**, **Adaptive Measure**, **Adaptive Width** and **XY Rotation**.
- **MAtricks**: a reference to a MAtricks pool object plus individual overrides. Possible overrides: Invert Style, Speed/Phase/Fade/Delay X/Y/Z, X/Y/Z, Block, Group, Wings, Width, Shuffle, Shift, Inv B/G/W, Invert X/Y/Z, Phaser Transform. "No Values" (for example No Fade) override MAtricks objects but "never" override values stored in referenced presets.
- Further lines in a preset recipe inherit the first line's values and MAtricks by reference, shown in `<>`. ([m3-preset-recipes], [rn-17])

### Cooking

- **Cook options** for `Cook <object> /<option>` ([m3-cue-recipe], [Cook keyword][m3-kw-cook], [Restart][m3-ok-restart]):
  - **Merge**: removes cooked values, cooks again and replaces matching values at the destination.
  - **MergeLowPriority**: the default when cooking automatically. Replaces cooked data and adds new data, and never touches data that was not cooked.
  - **Overwrite**: deletes the target's contents, then cooks.
  - **Remove**: deletes data that was cooked and never updated.
  - **Restart**: restarts recipe phasers, for example ended NShots.
  - `Cook DataPool Thru` recooks a whole show. ([Release notes 2.0][rn-20])
- **Automatic cooking**:
  - Editing a recipe line auto-cooks it (MergeLowPriority). Lines without a group do not auto-cook.
  - Deleting a cooked line auto-cooks the remaining lines. ([m3-cue-recipe])
  - Preset recipes "are automatically cooked into the preset". ([m3-recipes])
- **When a group or preset changes, the sources disagree.**
  - Release notes 1.7: "If presets or groups used in recipes are edited, they will be cooked automatically." ([rn-17])
  - Manual 2.5: if a group in a recipe changes after cooking, "the preset can be cooked again, and the changes will now reflect the group's changes" ([m3-presets]). Updated presets mean recipe presets and cues "might need to be recooked" ([m3-edit]).
  - The current behaviour is therefore unclear from the documentation.
- **Priority** ([m3-recipes], [m3-recipe-editor]):
  - Cue part values beat cue part recipe values, and preset values beat preset recipe values.
  - Within a recipe, the last line with the same selection and attribute wins. CleanUp removes the shadowed lines.
- **Three ways to use a recipe preset** ([m3-preset-recipes]; [Release notes 2.1][rn-21]):
  1. With a selection, not a template: it is cooked into the preset, and the programmer references the recipe preset.
  2. Without a selection: it cooks into the programmer for the _current_ selection. Preset values keep their preset links; hard values arrive unlinked. This is MA's suggested way to keep "template objects" for "complex looks based on grid values and MAtricks ranges".
  3. Recipe Template: the recipe lines themselves load into the programmer part.
- **Limits and markers**:
  - Recipes nest up to 10 levels. Circular references show a red infinity icon. ([m3-presets])
  - Pot icon colours: green (all standard lines cooked), violet (phaser lines cooked), red (a line failed), orange (mixed cooked and uncooked), open lid (template). ([m3-recipes])
- **Edit Recipe Mode** (programmer): tapping a group and then presets logs one recipe line per preset. Next Step plus another preset makes a phaser recipe (2.5). ([Edit Recipe Mode][m3-edit-recipe], [Release notes 2.5 features][rn-25f])

## 5. Colour idioms programmers use

These four idioms are assembled from the documented building blocks above. MA documents only the rainbow (with phase) and the two-preset step workflow as worked examples. The group, preset, MAtricks and phaser combinations below are **[inference]** unless a source is given.

1. **Two-colour alternate (odd/even), static or swapping**
   - Static: group _Truss A_ with MAtricks XGroup 2, X=1 → Color preset Red, Next (X=2) → Color preset Blue. Or as two recipe lines: same group, Red, XGroup 2 + X 1; same group, Blue, XGroup 2 + X 2.
   - Swapping: a two-step phaser, step 1 Red and step 2 Blue (Step + presets, [m3-phaser]).
     - Transition 0 % for a hard swap ([m3-kw-width]); 100 % (default) for a crossfade.
     - XGroup 2 with Phase From X 0 To X 180, so odd and even fixtures sit half a loop apart.
     - Speed from a speed master.
2. **Colour chase along a truss**
   - Group in truss order. A two-step phaser: step 1 colour A, step 2 colour B, or one colour with a dimmer step.
   - Phase "0 thru 360" across the row ([m3-qsg-phaser]). Measure = number of steps, or Adaptive Measure = number of positions ([m3-recipe-sheet]).
   - For a single moving "pixel", Adaptive Width on a two-step phaser lights "exactly one grid position … at a time".
   - Direction Forward or Backward picks the travel direction. XBlock n moves the chase in blocks of n.
3. **Rainbow across a rig**
   - Moving: MA's own example is a three-step phaser of Red, Green and Blue presets, with Phase "360" in the Phaser Editor "to spread the fixtures evenly". ([m3-rainbow])
   - Static: a MAgic colour preset with up to five points, cooked through a recipe so the reference is kept. ([m3-presets], [m3-use])
4. **Mirrored from the centre**
   - Any of the above with XWings 2. By default the range runs from the outer fixtures inward; InvertX (and InvertStyle All for colour) starts it from the centre. ([m3-preset-recipes], [m3-matricks])
   - With an odd count the centre fixture is the "edge fixture" ([m3-transform]).
   - For pan fans, add Transform Mirror, which then needs a preset to keep references. ([m3-transform])

## What an API modelled on this must decide

Each item is an open question. The desk's behaviour is given beside it as a reference point, not as a recommendation.

1. **Selection order against a fixed layout order.**
   - Desk: order is a grid built by the order of selection (Append X), stored in groups, and reorderable with grid tools, invert, shift and shuffle.
   - Open: do the ten named groups carry one fixed order and grid (1D, 2D or 3D) that MAtricks transforms, or can a call reorder fixtures? Is there a Y axis, needed for XWidth, Align Range and multi-row trusses?
2. **The order in which MAtricks properties combine.**
   - Desk: undocumented. The only documented ordering is grid, then preset values, then layers ([rn-17]).
   - Open: the API must fix and test an order for Block, Group, Wings, Width, Shift and Shuffle.
3. **Group count against group size.**
   - Desk: grandMA3 XGroup is a number of groups, grandMA2 Groups a group size; both give (i mod n).
   - Open: which name and meaning does the API use?
4. **Odd counts with wings.**
   - Desk: the centre is an "edge fixture" that follows only some values under Transform Mirror. Plain-range behaviour is undocumented.
   - Open: does the centre take the wing's end value, sit in both wings, or get excluded?
5. **Range endpoints.**
   - Desk: value ranges look end-inclusive; the phase special "0 thru 360" is end-exclusive on the circle; multi-point ranges (`a Thru b Thru a`) exist.
   - Open: does one range type serve both, and how does wrap-around work for phase and hue?
6. **Stepped against blended spreads.**
   - Desk: blocks and groups step; Thru, Align and MAgic blend, with Linear, Sinus, Slow or Fast spacing.
   - Open: which spread curves are offered, and are spreads across a colour range interpolated per channel or along a path (the MAgic example routes blue to yellow through magenta)?
7. **Reference semantics on update.**
   - Desk: live by reference, but added or removed attributes need Recast, absolute and relative layers update separately, and recipes may need recooking.
   - Open: does every change propagate immediately and completely?
8. **A deleted preset's references.**
   - Desk: cues get the values hard-coded (grandMA3); grandMA2 also hard-codes, and undo restores the preset but not the link.
   - Open: hard-code, refuse deletion while referenced, or leave a dangling reference with a defined output? Embedded presets and recipe lines after a delete are undocumented on the desk.
9. **Preset scope across device kinds.**
   - Desk: Selective, Global (per fixture type) or Universal (any fixture with the attribute; colour through the colour engine).
   - Open: is a colour preset universal across heads, lasers and LED walls, and who translates the colour? What does a preset do on a group it holds no data for: nothing, an error, or a universal fallback?
10. **Speed in beats.**
    - Desk: speed in BPM, Hz or s per beat; Width is a % of a beat; Measure is beats per loop; 16 speed masters from 0 to 225 BPM with scale factors; one audio BPM master.
    - Open: with a beat-based show clock, is phaser speed a multiplier of the show tempo, a measure in beats, or both? Are speed masters needed, or is the show clock the one master?
11. **Phase continuity on jumps and pauses.**
    - Desk: with Sync, position follows a common timeline; without it, a phaser restarts on trigger; Morph glides phase changes between cues; Pause freezes phasers, and resume behaviour is undocumented.
    - Open: is a phaser's position a pure function of the beat clock, and what happens on a cue jump, a re-trigger, a pause and a tempo change?
12. **Recipes: cooked snapshot or live evaluation.**
    - Desk: cooks into stored values, auto-cooks in some cases and needs Cook in others, and the sources disagree on group or preset changes.
    - Open: evaluate group + preset + MAtricks live on every change, or snapshot with explicit recook? Which precedence applies when two lines or a recipe and a stored value hit one attribute (desk: last line wins, stored beats recipe)?
13. **Absolute against relative layers.**
    - Desk: kept separate in presets, cues and phaser steps; relative steps ride on an absolute base (a circle around a position).
    - Open: does the API need relative values, at least for position and laser geometry?
14. **Depth and cycles.**
    - Desk: embedded chains warn when deep; recipes nest 10 levels; circular references are flagged, not refused.
    - Open: refuse cycles outright, and set a fixed depth limit?
15. **Mirroring for position.**
    - Desk: Transform Mirror changes values to hard values and loses preset references unless it is stored in a preset with the MAtricks; grandMA2 uses a negative wing or Wingstyle.
    - Open: is mirroring a property of the spread or of the values?
16. **No programmer.**
    - Desk: everything passes through a per-user programmer (selection, active values, Stomp, Extract, temporary modes).
    - Open: which of these operations have an API meaning, and which disappear?

## Not found or unverified

- **Order of MAtricks properties**: the order in which Block, Group, Wings, Width, Shift and Shuffle combine is not found in any MA manual or release note.
- **Wings on an odd count**: how a plain value range falls on the centre fixture is not documented. The 0, 20 … 100 … 20, 0 example on 11 fixtures is inference.
- **Exact range values**: the numbers in the examples (0, 11.1 … 100; phase 0, 36 … 324; the block, group and wing spreads) are worked out from the definitions, not printed by MA.
- **Typed phase command**: whether `At Phase 0 Thru 360` typed on the command line wraps like the calculator special is not stated.
- **Selection order by command**: that `Fixture 10 Thru 1` or `Fixture 1 + 5 + 3` sets the order exactly is from memory, unverified.
- **XShift detail**: whether shifted positions wrap or fall off the end is not documented.
- **References after deletion**: what happens to embedded presets, recipe lines and phaser steps that reference a deleted preset is not documented. A red, uncookable recipe line seems likely but is unverified.
- **Dropped fixture data**: what a cue outputs for a fixture whose data is later dropped from a referenced preset is not documented.
- **Recooking on change**: whether recipes recook automatically when a group or preset changes in grandMA3 2.5 is unclear. Release notes 1.7 say yes, and the 2.5 manual says they "might need to be recooked".
- **Pause and resume**: whether a resumed phaser continues from the paused point or rejoins the common timeline is not documented. Goto or Go to a cue with the same phaser, beyond Morph and Sync, is not documented either.
- **Value ranges**: the full ranges of Width, Accel, Decel and the phaser Speed layer are not stated. Only examples (0–200 % width, −100 to 200 % accel) and the speed-master range of 0–225 BPM are documented.
- **Unreachable pages**:
  - `help2.malighting.com/Page/grandMA3/...` (older 1.x manual pages) returned 404 to automated fetches.
  - `selection_grid.html`, `speed_master.html`, `keyword_sync.html` and `keyword_accel.html` do not exist under the 2.5 path. The matching content was read from `operate_selection.html`, `masters_speed.html` and `cue_sequence_sheet.html`.
- **Training material**: MA's own training material (MA University e-learning) was not reachable without an account and was not used.

[m3-presets]: https://help.malighting.com/grandMA3/2.5/HTML/presets.html
[m3-pools]: https://help.malighting.com/grandMA3/2.5/HTML/presets_pools.html
[m3-create]: https://help.malighting.com/grandMA3/2.5/HTML/presets_create.html
[m3-use]: https://help.malighting.com/grandMA3/2.5/HTML/presets_use.html
[m3-edit]: https://help.malighting.com/grandMA3/2.5/HTML/presets_edit.html
[m3-preset-recipes]: https://help.malighting.com/grandMA3/2.5/HTML/presets_recipes.html
[m3-kw-preset]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_preset.html
[m3-kw-recast]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_recast.html
[m3-matricks]: https://help.malighting.com/grandMA3/2.5/HTML/matricks.html
[m3v20-matricks]: https://help.malighting.com/grandMA3/2.0/HTML/matricks.html
[m3-block]: https://help.malighting.com/grandMA3/2.5/HTML/matricks_block.html
[m3-mgroup]: https://help.malighting.com/grandMA3/2.5/HTML/matricks_group.html
[m3-wings]: https://help.malighting.com/grandMA3/2.5/HTML/matricks_wings.html
[m3-width]: https://help.malighting.com/grandMA3/2.5/HTML/matricks_width.html
[m3-shuffle]: https://help.malighting.com/grandMA3/2.5/HTML/matricks_shuffle.html
[m3-transform]: https://help.malighting.com/grandMA3/2.5/HTML/matricks_transform.html
[m3-kw-matricks]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_matricks.html
[m3-grid]: https://help.malighting.com/grandMA3/2.5/HTML/operate_selection.html
[m3-grid-tools]: https://help.malighting.com/grandMA3/2.5/HTML/selection-grid-tool-bar.html
[m3-group]: https://help.malighting.com/grandMA3/2.5/HTML/group.html
[m3-group-create]: https://help.malighting.com/grandMA3/2.5/HTML/group_create.html
[m3-align]: https://help.malighting.com/grandMA3/2.5/HTML/operate_align.html
[m3-kw-align]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_align.html
[m3-phaser]: https://help.malighting.com/grandMA3/2.5/HTML/phaser.html
[m3-phaser-editor]: https://help.malighting.com/grandMA3/2.5/HTML/phaser_editor.html
[m3-rainbow]: https://help.malighting.com/grandMA3/2.5/HTML/phaser_create_rainbow.html
[m3-circle-preset]: https://help.malighting.com/grandMA3/2.5/HTML/phaser_create_circle_preset.html
[m3-qsg-phaser]: https://help.malighting.com/grandMA3/2.5/HTML/qsg_phasers.html
[m3-kw-phase]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_phase.html
[m3-kw-width]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_width.html
[m3-kw-measure]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_measure.html
[m3-kw-speedmaster]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_speedmaster.html
[m3-kw-master]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_master.html
[m3-kw-stomp]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_stomp.html
[m3-kw-pause]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_pause.html
[m3-speedmasters]: https://help.malighting.com/grandMA3/2.5/HTML/masters_speed.html
[m3-seq-sheet]: https://help.malighting.com/grandMA3/2.5/HTML/cue_sequence_sheet.html
[m3-playback]: https://help.malighting.com/grandMA3/2.5/HTML/cue_playback.html
[m3-shapes]: https://help.malighting.com/grandMA3/2.5/HTML/shapes.html
[m3-recipes]: https://help.malighting.com/grandMA3/2.5/HTML/recipes.html
[m3-recipe-sheet]: https://help.malighting.com/grandMA3/2.5/HTML/recipe-sheet.html
[m3-recipe-editor]: https://help.malighting.com/grandMA3/2.5/HTML/recipe-editor-window.html
[m3-edit-recipe]: https://help.malighting.com/grandMA3/2.5/HTML/edit-recipe-mode.html
[m3-cue-recipe]: https://help.malighting.com/grandMA3/2.5/HTML/cue_recipe.html
[m3-kw-cook]: https://help.malighting.com/grandMA3/2.5/HTML/keyword_cook.html
[m3-ok-restart]: https://help.malighting.com/grandMA3/2.5/HTML/ok_restart.html
[rn-16]: https://help.malighting.com/grandMA3/2.5/HTML/key_rn_v1_6.html
[rn-17]: https://help.malighting.com/grandMA3/2.5/HTML/key_rn_v1_7.html
[rn-18]: https://help.malighting.com/grandMA3/2.5/HTML/key_rn_v1_8.html
[rn-19]: https://help.malighting.com/grandMA3/2.5/HTML/key_rn_v1_9.html
[rn-20]: https://help.malighting.com/grandMA3/2.5/HTML/key_rn_v2_0.html
[rn-21]: https://help.malighting.com/grandMA3/2.5/HTML/key_rn_v2_1.html
[rn-23]: https://help.malighting.com/grandMA3/2.5/HTML/key_releasenotes_2-3.html
[rn-24f]: https://help.malighting.com/grandMA3/2.5/HTML/rn_features-2-4.html
[rn-24c]: https://help.malighting.com/grandMA3/2.5/HTML/rn_changes-2-4.html
[rn-25f]: https://help.malighting.com/grandMA3/2.5/HTML/rn_features-2-5.html
[m2-presets]: https://help.malighting.com/grandMA2/en/help/key_presets.html
[m2-delete]: https://help.malighting.com/grandMA2/en/help/key_presets_delete.html
[m2-embedded]: https://help.malighting.com/grandMA2/en/help/key_presets_embedded.html
[m2-toolbar]: https://help.malighting.com/grandMA2/en/help/key_matricks_toolbar.html
[m2-kw-interleave]: https://help.malighting.com/grandMA2/en/help/key_keyword_matricksinterleave.html
[m2-kw-blocks]: https://help.malighting.com/grandMA2/en/help/key_keyword_matricksblocks.html
[m2-blocks]: https://help.malighting.com/grandMA2/en/help/key_matricks_blocks.html
[m2-kw-groups]: https://help.malighting.com/grandMA2/en/help/key_keyword_matricksgroups.html
[m2-groups]: https://help.malighting.com/grandMA2/en/help/key_matricks_groups.html
[m2-kw-wings]: https://help.malighting.com/grandMA2/en/help/key_keyword_matrickswings.html
[m2-wings]: https://help.malighting.com/grandMA2/en/help/key_matricks_wings.html
[m2-kw-filter]: https://help.malighting.com/grandMA2/en/help/key_keyword_matricksfilter.html
[m2-effects]: https://help.malighting.com/grandMA2/en/help/key_effects.html
[m2-effects-predef]: https://help.malighting.com/grandMA2/en/help/key_effects_predefined.html
[m2-effects-presets]: https://help.malighting.com/grandMA2/en/help/key_effects_effect_using_presets.html
[m2-forms]: https://help.malighting.com/grandMA2/en/help/key_effects_create_forms.html
[m2-layers]: https://help.malighting.com/grandMA2/en/help/key_of_layers_in_sheets_channel_and_fixture.html
[m2-kw-sync]: https://help.malighting.com/grandMA2/en/help/key_keyword_synceffects.html
[m2-speedmasters]: https://help.malighting.com/grandMA2/en/help/key_adv_exec_spec_master_speed.html
[m2-ratemasters]: https://help.malighting.com/grandMA2/en/help/key_adv_exec_spec_master_rate.html
[f-ma2-wing]: https://forum.malighting.com/forum/thread/32579-effects-with-wing/
[f-ma3-wings]: https://forum.malighting.com/forum/thread/3954-matricks-pan-pan-tilt-wings/

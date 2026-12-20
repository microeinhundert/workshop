# Perihelion

The terms of Perihelion, a concert stage rendered in Unreal Engine and played from the browser: the Unreal project (`projects/perihelion/apps/stage`, `@microeinhundert/perihelion-stage`) and its decisions ([`docs/adr/`](docs/adr/), from 0033).

## Language

### The place

**Stage**:
The rendered venue as one whole: the platform, the **Rig**, the LED wall, the hall and the crowd, in Unreal, looking as the **Original** does.
_Avoid_: Scene, level, map

**Original**:
The three.js study of the **Stage** (`Perihelion.html`) that the Unreal **Stage** rebuilds: its positions, sizes, looks and timing are the reference.
_Avoid_: Prototype, web version, reference scene

**Rig**:
Everything hung or stood on the **Stage** that carries **Fixtures**: trusses, towers, rails and their battens.
_Avoid_: Truss system, grid

**Fixture**:
One light on the **Rig** that a **Cue** can aim, colour or dim: a moving head, a wash, a scanner, a strobe.
_Avoid_: Lamp, light, unit

**View**:
One of the fixed places a person watches the **Stage** from: Floor, In crowd, Crane, Booth, Solo, Stage, Hall and Front row.
_Avoid_: Camera, shot, angle

### The performance

**Show**:
One performance of a **Score** on the **Stage**, from its first beat to its last.
_Avoid_: Run, playback, session

**Score**:
The timeline a **Show** plays: its tempo and its **Acts**, each beat of which says what the **Stage** does. The **Original**'s has six **Acts** at 128 BPM.
_Avoid_: Timeline, program, sequence

**Act**:
A section of a **Score**, 32 beats long, with its own energy and effects (the pyrotechnics fire in some **Acts** only).
_Avoid_: Scene, part, section

**Phrase**:
Sixteen beats of an **Act**: the main look, then a **Cue** that answers it for eight beats.
_Avoid_: Bar, measure

**Cue**:
A look the **Stage** takes for a stretch of a **Phrase**: where the **Fixtures** aim, the LED motif, the backdrop's level, the scanners and the colour.
_Avoid_: Preset, scene, state

**Director**:
What plays a **Show**: it follows the music, chooses the **Score** and sends the **Stage** each **Cue** as it falls due. It runs in the browser, where the track is chosen.
_Avoid_: Controller, console, operator

### Building it

**Generator**:
What builds the **Stage**'s meshes, materials and map from code, so none of them is drawn by hand.
_Avoid_: Importer, builder, baker

**Finish**:
The last passes over a rendered frame before it is shown (tone mapping and the resolve of its edges), matched to the **Original**'s.
_Avoid_: Post-processing, grade, filter

## Relationships

- A **Director** plays one **Show** at a time on one **Stage**; the **Show** follows one **Score**.
- A **Score** is made of **Acts**, an **Act** of **Phrases**, and each **Phrase** carries one **Cue**.
- A **Cue** changes what the **Stage** shows, never where a person watches it from: a **View** is the watcher's choice.
- The **Generator** builds the **Stage**; a **Show** only plays on what it built.

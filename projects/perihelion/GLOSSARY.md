# Perihelion

The terms of Perihelion, a concert stage rendered in Unreal Engine and played from the **Launcher**: the Unreal project (`projects/perihelion/apps/stage`, `@microeinhundert/perihelion-stage`) and its command line (`projects/perihelion/packages/stage-cli`), the **Launcher** and their decisions ([`docs/adr/`](docs/adr/)).

## Language

### The design

**Stage plan**:
The drawing every design measurement is written in: metres, across the **Stage** toward the audience's right, up, and toward the audience, from the centre line at the hall floor, 16.9 m downstage of the LED wall.
_Avoid_: World, scene space (for this frame)
_In the docs_: left out

**House left**, **House right**:
The two sides of the **Stage** as the audience sees them: house left is the audience's left, negative x in the **Stage plan**; house right the audience's right, positive x. The performers facing the audience see them the other way round: house left is their right, called stage right in a theatre, and house right their left, stage left.
_Avoid_: Stage left and stage right (for the audience's sides), left and right alone
_In the docs_: left out

**Design sheet**:
The written record of the design: what stands where on the **Stage plan**, how large, of what **Finish** and colour, how the **Show** moves and how it looks from each **View**. It is the one source of every number the **Stage** is built from.
_Avoid_: Inventory, spec, golden values
_In the docs_: left out

**Design sample**:
What the design has the **Rig** and the **Score** hold at given moments, value by value, which the tests hold the **Stage** to.
_Avoid_: Golden values, fixture (for test data)
_In the docs_: left out

### The place

**Stage**:
The rendered venue as one whole: the platform, the **Rig**, the LED wall, the hall and the crowd.
_Avoid_: Scene, level, map
_In the docs_: with a capital

**Hall**:
The building round everything else of the **Stage**: its roof and the **Rigging grid** under it, its outer walls, its floor and its **Stands**. Nothing of it moves with a **Show**.
_Avoid_: Arena, room, shell, venue (for the building alone)
_In the docs_: left out

**Rigging grid**:
The fifteen beams under the **Hall**'s main trusses that everything the **Show** flies hangs from, and the **Strobe field** with it. Its underside is the clear height, 24 m.
_Avoid_: Ceiling, girders, truss grid
_In the docs_: left out

**Strobe field**:
The fifty-six **Strobes** under the **Rigging grid**, eight rows of seven over the whole audience, that the **Score** fires together, by row, by column or singly.
_Avoid_: Strobe wall, blinders, matrix
_In the docs_: left out

**Strobe**:
One of the fifty-six lamps of the **Strobe field**, over the whole audience: a white bar of twelve segments between two plates of colour, on a fixed bracket. It is no **Fixture**: it has no **Pan**, no **Zoom** and no beam.
_Avoid_: Strobe (for a **Fixture**'s flashing **Shutter**), blinder, flasher

**Stand**:
A run of seats along a side or the back of the **Hall**, on one level: a balcony, or the upper tier over each side's third fascia. It is built in bays of 8 m from aisle to aisle.
_Avoid_: Gallery, tribune, terrace (for the whole)
_In the docs_: left out

**Vomitory**:
A way in through the rows of the upper tier, from the walkway under it.
_Avoid_: Tunnel, mouth (outside the code), entrance
_In the docs_: left out

**Working light**:
The **Hall**'s own lamps, which burn while a crew builds and an audience finds its seats, and are dark in a **Show**.
_Avoid_: House lights (for the whole), ambient light, debug light
_In the docs_: left out

**Haze**:
The droplets the hazers keep in the **Hall**'s air, which show every light that crosses them. It is one air for all of them: here thicker and there thinner, folded and drifting, so what one beam shows of it goes on in the next.
_Avoid_: Fog (a CO2 jet's), smoke (a **Smoke machine**'s), mist, atmosphere
_In the docs_: left out

**Smoke machine**:
One of twelve machines on the **Stage** that boil fluid into warm white smoke: six along its lip that throw it straight up as columns, and six upstage and in the wings that lay it over the deck as a bed. There is none in the roof or in the **Hall**.
_Avoid_: Fogger, hazer (which keeps the **Haze**), smoke jet
_In the docs_: left out

**Smoke**:
What a **Smoke machine** throws: the **Haze**'s own droplets, a hundred times as dense. It rises, rolls up into lobes, hides what is behind it, glows only where light reaches it, and hangs for most of a minute before it thins into the **Haze**. A CO2 jet's **Fog** is another thing: cold, heavy and gone in two seconds.
_Avoid_: Fog, steam, cloud (for the whole)
_In the docs_: left out

**Confetti cannon**:
One of twelve twin-barrelled cannons under the roof's trusses, over the **Stage**'s lip and the front of the audience, loaded for one shot and fired together at the **Show**'s peak.
_Avoid_: Confetti blower (which streams), popper, launcher
_In the docs_: left out

**Confetti**:
The pieces of tissue and metal-coated film the **Confetti cannons** throw. Each falls by itself, spinning about its long side, for a minute and more, and stays where it lands until the next shot's pieces come down on it.
_Avoid_: Particles, streamers, paper
_In the docs_: left out

**Shaft**:
A **Fixture**'s beam as the **Haze** shows it in the air, from its lens to the first solid thing in its way.
_Avoid_: Ray, cone (outside the code), god ray
_In the docs_: left out

**Mote**:
A speck of dust or lint in the **Hall**'s air, seen close to a camera where a beam crosses it and nowhere else.
_Avoid_: Particle, sparkle, grain
_In the docs_: left out

**Rig**:
Everything hung or stood on the **Stage** that carries **Fixtures**: trusses, towers, **Rails**, **Flown battens** and **Gap columns**.
_Avoid_: Truss system, grid
_In the docs_: with a capital

**Rail**:
One of seven trusses hung over the stage, each carrying seven **Fixtures** and an LED strip, that the **Score** raises, lowers and rolls.
_Avoid_: Bar, pipe

**Flown batten**:
One of twenty trusses hung over the audience in four banks, each carrying eight **Fixtures** and ribbon screens, that the **Score** flies through set poses and drops.
_Avoid_: Flying bar, audience truss

**Gap column**:
One of ten upright arrays in the gaps between the LED wall's wings, five a side: **Fixtures** one above the other at the ladders' pitch, two places of each taken by laser projectors, all on a slim mast hidden behind them.
_Avoid_: Gap ladder, light column, pillar

**Fixture**:
One moving head on the **Rig** (a base, a yoke and a head) that a **Look** sets by its **Pan**, **Tilt**, **Dimmer**, colour, **Zoom** and **Shutter**.
_Avoid_: Lamp, light, unit, beam

**Key light**:
The light from in front that gives the performer a face before the LED wall: two **Fixtures** of the front bank of **Flown battens**, a key and a weaker fill from the other side, cut to him by their blades and part of no **Look** or **Cue**.
_Avoid_: Front light (for these two), follow spot, special, spotlight
_In the docs_: left out

**Mounting**:
How a **Fixture** is fixed to its **Carrier**: upright on its base (the base's axis up) or hung under a truss (the axis down), which sets the frame its **Pan** and **Tilt** turn in.
_Avoid_: Orientation, hang
_In the docs_: left out

**Carrier**:
What a **Fixture**, a screen or a truss stands or hangs on: the **Stage** or a fixed truss, a **Rail** or a **Flown batten**. A moving **Carrier** takes what it holds with it, and its tilt turns the frame of all of it.
_Avoid_: Parent, mount, truss (for this sense)
_In the docs_: left out

**Finish**:
What a surface of the **Stage** is made of (coated body, machined trim, lens glass, brushed aluminium…), one look of material each.
_Avoid_: Material (for this sense), skin, shader
_In the docs_: left out

**View**:
One of the fixed places a person watches the **Stage** from: Floor, In crowd, Crane, Booth, Stage, Hall and Front row.
_Avoid_: Camera, shot, angle
_In the docs_: with a capital

**Image**:
How a camera renders a **View**: its lens, exposure, bloom, flares, grain, vignette and tone.
_Avoid_: Grade, post-processing, finish
_In the docs_: left out

**Line-up**:
The exposure a **View**'s camera is set to before the **Show**, for what it frames: a sensitivity and an aperture at the one shutter every **View** has.
_Avoid_: Default exposure, base exposure
_In the docs_: left out

**Ride**:
How far a **View**'s camera stands open of its **Line-up** as the **Show** goes on, in stops: by the **Acts** where it is a camera's, by how bright the **Show** is where it is a person's eye.
_Avoid_: Auto exposure, exposure compensation, adaptation (for a camera's)
_In the docs_: left out

### The performance

**Show**:
One performance on the **Stage**, of up to 90 minutes: the built-in **Score**, which begins again at its end, or one **Track** or several in a row, each with the **Score** over it. A **Track** begins as the one before it ends, or after a **Pause**, and the **Show** ends with the last.
_Avoid_: Run, session
_In the docs_: with a capital

**Pause**:
The time a person leaves between two **Tracks** of a **Show**, in which the **Stage** is dark and silent in its haze and the audience waits. It counts to the **Show**'s length. To hold the transport is another thing.
_Avoid_: Gap (which is between the **Tracks** of a record, and here the lasers' columns), break (a **Track**'s own quiet section)
_In the docs_: left out

**Opening**:
What the **Stage** plays before the first beat of a **Show** that is started from its beginning: twenty-six seconds of a star that comes out of the dark, the Earth that covers it, the artist's name across the ring that is left, and one hit, which is that beat. A jump or a pause never brings it on. The transport holds it and plays it on where it stands, as it does the **Show**, and a jump to any second ends it.
_Avoid_: Intro (a **Track**'s own first section), countdown, trailer
_In the docs_: with a capital

It has a clock of its own and belongs to no **Act**, and the **Director** may leave it out or skip it. It is heard from the PA in the **Hall**, and its light follows its sound.

**Score**:
The program a **Show** plays: its tempo and its **Acts**, each beat of which says what the **Stage** does. The built-in **Score** has six **Acts** at 128 BPM.
_Avoid_: Timeline, sequence, show file

A **Track**'s is written over its **Grid**, by a model, by hand or by both. It is a document of its own beside the **Music**, and brings the presets, drawings, **Stored positions** and **Looks** its **Clips** name. It also says what a person changed or deleted, which the model leaves as it is.

**Act**:
A section of a **Score** with its own palette and effects (the pyrotechnics fire in some **Acts** only): 32 beats long in the built-in **Score**.
_Avoid_: Scene, part, section
_In the docs_: with a capital

In a **Track**'s **Score** it is as long as the music's own section.

**Phrase**:
Sixteen beats of an **Act** of the built-in **Score**: the **Act**'s main **Look**, then a **Cue** that answers it for eight beats.
_Avoid_: Bar, measure
_In the docs_: with a capital

**Look**:
Everything the **Stage** shows at one moment, in a lighting desk's terms: each **Fixture**'s pan, tilt, dimmer, colour, zoom and strobe, the **Rails**' and **Flown battens**' poses, the screens' content, the lasers' pattern, the pyro and the CO2.
_Avoid_: State, frame, preset
_In the docs_: with a capital

A **Track**'s **Score** stores **Looks** under names for its **Clips** to play. Such a one covers only the parts of the **Stage** it sets and leaves the rest free, may move, and never holds effects such as the pyro.

**Stored position**:
Where the heads of some groups point, their **Pan** and **Tilt** alone, which a **Score** holds under a name. Every **Clip** and **Look** that names it follows as it changes.
_Avoid_: Position preset, focus, pose (a truss's)
_In the docs_: left out

**Cue**:
A stored **Look** the **Score** fades into at a set beat and out of again: in each **Phrase**, where the **Fixtures** aim, the LED motif, the backdrop's level, the laser pattern and the gel.
_Avoid_: Preset, scene, answer

**Colour preset**:
A colour the **Desk** holds under a name, which every colour that names it follows as it changes. `Key` and `Accent` are the two of the palette, always there; a person stores and removes the others.
_Avoid_: Swatch, gel (a **Cue**'s), palette (the two colours of an **Act**), preset (without "colour")

**Selection**:
Which of the **Fixtures**, laser projectors or panels of the **Screens** a command names take part, and the place each has among them: every second one, neighbours together, halves mirrored.
_Avoid_: Filter, query, group (a row of **Fixtures** the rig has)

**Spread**:
Several values of one channel laid over the places of a **Selection**, the first place taking the first and the last place the last.
_Avoid_: Fan (a shape of beams), gradient (outside the docs' example), range (what a channel takes)
_In the docs_: with a capital

**Phaser**:
Steps a channel walks through over and over in time with the **Show**'s beat, each place of the **Selection** as far behind as its phase says: a chase, a wave.
_Avoid_: Effect (the pyrotechnics and jets), animation, LFO

**Swing**:
A **Phaser** whose steps are added to what the channel shows, so it moves about a value.
_Avoid_: Relative phaser, offset (which picks the first of a **Selection**), modulation

**Mark**:
The position a **Fixture** moves to in the dark before its **Cue** opens it, so the audience sees the light come on where it belongs and never the head turning.
_Avoid_: Pre-position, preset, move in black (as a noun)
_In the docs_: left out

**Accent**:
A strike of light the **Score** places on one beat of the music and lets ring out: the few moments a **Show** may jump instead of fade.
_Avoid_: Hit (outside the code), pulse, flash (which is a **Strobe**'s), strobe (a lamp)
_In the docs_: left out

**Director**:
The part of the **Launcher** that plays a **Show**: it has the **Stage** load its **Tracks** and their **Scores**, starts, stops and seeks, and sends what changes while a **Score** is edited.
_Avoid_: Controller, console, operator
_In the docs_: left out

### The programming

**Launcher**:
The desktop app a person downloads: it fetches the **Stage**, keeps it up to date and starts it.
_Avoid_: Web app, client, studio

It keeps the **Tracks** and their **Scores**, has a **Score** programmed, edits it and holds the **Director**.

**Track**:
One piece of music a person has added to the **Launcher**, with the **Music** measured from it. The **Stage** asks for it by an ID.
_Avoid_: Song, audio file, lane (which holds **Clips**)
_In the docs_: left out

**Music**:
The document of what is measured from a **Track**'s sound: its **Grid**, its **Onsets** and its **Energy**.
_Avoid_: Analysis, metadata, beat data
_In the docs_: left out

**Energy**:
How much is going on in a **Track** from one moment to the next, from 0 to 1, which a **Clip** may follow. An **Act** gives the crowd an energy of its own.
_Avoid_: Loudness, intensity, volume
_In the docs_: left out

**Announcement**:
What the **Launcher**'s voice says during the **Opening**, by the artist's name or in generic words where none is known: a greeting and a welcome, each a sound of its own. Where the voice gets a name wrong, the person writes how to say it, which the LED wall never shows. The **Stage** asks for it by an ID.
_Avoid_: Voice-over, jingle, intro
_In the docs_: left out

**Grid**:
Where every beat and every bar of a **Track** falls in its time, a changing tempo included. The **Rigging grid** is another thing.
_Avoid_: Tempo map, beat map
_In the docs_: left out

**Onset**:
The moment a sound of a **Track** begins, such as a kick or a snare, which a **Clip** may answer.
_Avoid_: Hit, transient, trigger
_In the docs_: left out

**Lane**:
One row of a **Score** in the editor, for one group of the **Rig**, for **Looks** or for one effect, on which **Clips** lie.
_Avoid_: Track (which is the music), channel (which is the **Desk**'s), layer
_In the docs_: left out

**Clip**:
What a **Lane** plays from one beat to another: a setting, a movement or a stored **Look** with its fades, which may answer the **Onsets** or follow the **Energy**.
_Avoid_: Block, event, region
_In the docs_: left out

Two of one **Lane** may touch and never overlap. One that a person changed is marked, and the model leaves it alone.

### The desk

**Desk**:
The **Stage**'s lighting desk: what turns the **Score** and the commands a program sends into the **Look** the **Stage** shows, channel by channel, as a real lighting console does. Its channels are the **Show**'s state, the **Fixtures**, the trusses, the lasers, the **Strobes**, the **Pixel lines** and the **Screens**.
_Avoid_: Console, controller, mixer
_In the docs_: with a capital

**Playback**:
The **Desk** playing what is on at its moment, the **Score** or the **Opening** that leads into it, on every channel the **Programmer** holds no value for. During the **Opening** what the **Programmer** holds waits for the **Show**'s first beat.
_Avoid_: Autopilot, show mode

**Programmer**:
The **Desk**'s store of the values a program sets, which override **Playback** field by field (a **Fixture** whose **Dimmer** is programmed keeps **Playback**'s **Pan**) until they are **Released**.
_Avoid_: Override, manual mode

**Release**:
Clearing what the **Programmer** holds on one or more channels, so **Playback** plays them again from the transport's moment.
_Avoid_: Reset, clear
_In the docs_: with a capital

**API version**:
The number the **Stage** answers to a program that asks first what it speaks to (`GetApi`), raised by every change the program would see in what it sends to the **Desk** or reads back. A program built for another number sends nothing.
_Avoid_: Protocol version, build number, revision

**Pan**:
How far a **Fixture**'s yoke turns about its base's axis: degrees, −270 to 270, 0 facing the audience.
_Avoid_: Yaw, rotation
_In the docs_: with a capital

**Tilt**:
How far a **Fixture**'s head turns away from its base's axis: degrees, 0 (straight out of the base) to 180, 90 level; the head stops at 135.
_Avoid_: Pitch, elevation
_In the docs_: with a capital

**Dimmer**:
A **Fixture**'s intensity: 0 (dark) to 1. The light goes by its square, so half a dimmer gives a quarter of the light, which the eye takes for about half.
_Avoid_: Brightness, level
_In the docs_: with a capital

**Shutter**:
How far a **Fixture**'s shutter is open, 0 (closed) to 1 (open), and how it moves: steady, strobing, at random or in pulses, a strobe at 0 to 20 flashes a second, of which the **Flicker limit** lets three pass.
_Avoid_: Strobe (for the shutter as a whole, and the lamp of the **Strobe field**), blackout

**Flash**:
One rise and fall of a **Strobe**'s or a **Shutter**'s light, full at once and gone at once, or with a tail where the **Cue** asks for one.
_Avoid_: Pulse, blink, hit (outside the code)
_In the docs_: left out

**Pixel line**:
One of seven lines of light along the **Hall** under the **Rigging grid**, from over the **Stage** to the back, that carry colour and movement along their length.
_Avoid_: Spine, LED strip (the **Rails**' and the balconies'), beam (the **Rigging grid**'s)

**Pixel tube**:
One metre of a **Pixel line**: a profile with fifty pixels under a round diffuser.
_Avoid_: Batten (a **Flown batten**), neon, bar
_In the docs_: left out

**Runner**:
A lit stretch that travels along a **Pixel line**.
_Avoid_: Chase (which goes from one lamp to the next), pulse, comet

**Screens**:
The LED panels of the **Stage** that show **Pictures**, 39 in five groups: the main wall, the ten wings beside it, the booth's front, one on each **Rail** and one on each **Flown batten**, which shows its picture on both faces.
_Avoid_: Video, display, monitor

**Picture**:
What **Screens** show: one to four **Layers** laid over each other, drawn new for every frame.
_Avoid_: Video, clip, content (outside "the screens' content"), **Look** (the whole **Stage**'s)
_In the docs_: with a capital

**Layer**:
One part of a **Picture** under a name of its own: what its **Screen generator**, such as `rings` or `aurora`, draws in up to five colours, with up to four effects, moving in a cycle of the **Show**'s beats.
_Avoid_: Track, channel (what the **Desk** releases), sheet

**Screen generator**:
What draws a **Layer** from numbers alone, by its name: `rings`, `aurora`, `tunnel`. The API's field is `Generator`.
_Avoid_: **Generator** (which builds the **Stage**), shader, clip
_In the docs_: left out

**Screen drawing**:
An SVG a **Layer** shows, sharp at every size, which the **Layer** can draw line by line, uncover, recolour and light. As the mask of any other **Layer** it says where that one shows.
_Avoid_: Image, texture, logo (one use of it), drawing (without "screen": the **Stage plan** is one)
_In the docs_: left out

**Screen preset**:
A **Picture** the **Desk** holds under a name, which every panel that shows it follows as it changes. Removed, it leaves them the **Layers** they had last.
_Avoid_: Scene, clip, preset (without "screen")

**Crossing**:
How a **Picture** comes in over the one the **Screens** showed before: at once, faded, through black, or with an edge or a circle that opens, begun at once or on a beat.
_Avoid_: Transition (a step's, in a **Phaser**), fade (one kind of it), cut (another)

**Flicker limit**:
How often everything that can light a large part of the picture may flash, taken together: three times in any second and eleven in any five, held behind the **Desk** whatever asks for more.
_Avoid_: Safety mode, epilepsy filter

**Flash forecast**:
What the **Desk** expects of the **Flicker limit** in the seconds ahead, for the light of the whole room as it is programmed now and as the **Clips** of the **Score** go on to light it: every flash passes, some are held back, or it is still looking.
_Avoid_: Flicker warning (the **Flash warning** is for the viewer), prediction
_In the docs_: left out

**Flash left out**:
A flash of the **Score** that the **Flicker limit** does not let through when the **Score** is played from its start without the **Programmer**. The **Stage** looks for them once a **Score** is loaded and names each by its **Clips** and its beat.
_Avoid_: Held back (what the limit does to any light while it plays), lost flash, violation

**Flash warning**:
What stands before the first **Show** of a session: it says that the lights flash and whom that can harm, offers **Softened flashes**, and holds the **Show** on its opening moment until the viewer answers.
_Avoid_: Epilepsy warning, splash screen, disclaimer
_In the docs_: left out

**Softened flash**:
What the **Desk** gives in place of a **Flash** or an **Accent** where the viewer asked for none: light that swells and fades, a **Strobe**'s and a flashing **Shutter**'s at a twentieth of full. The rest of the **Show** stays as it is, and the **Stage** keeps the choice from one session to the next.
_Avoid_: Safe mode, reduced motion, dimmed flash
_In the docs_: left out

**Zoom**:
The full angle of a **Fixture**'s beam: degrees, 5 to 55.
_Avoid_: Beam angle, spread, focus
_In the docs_: with a capital

### Building it

**Generator**:
What builds the **Stage**'s meshes, materials and map from code, so none of them is drawn by hand.
_Avoid_: Importer, builder, baker
_In the docs_: left out

### Giving it out

**Version**:
One downloadable build of the **Stage** or of the **Launcher**, named by a Semantic Version. The word is the shared updates package's, which knows neither of the two.
_Avoid_: Release (which clears the **Programmer**), update (which fetches one), **API version**
_In the docs_: left out

**Version list**:
The signed text that names the archive, the size and the hashes of each **Version** of one product. The word is the shared updates package's too.
_Avoid_: Release list, manifest, feed, appcast
_In the docs_: left out

**Working Version**:
A **Version** of the **Stage** that has reached the running state at least once on this machine.
_Avoid_: Good version, stable version, last version
_In the docs_: left out

**Refused Version**:
A **Version** that was tried and did not start, and is never tried again.
_Avoid_: Bad version, broken version, blocked version
_In the docs_: left out

**Update**:
Fetching a newer **Version** beside the one in use and changing over to it.
_Avoid_: Upgrade, patch, installation (a first **Version**'s)
_In the docs_: left out

## Relationships

- The **Design sheet** says what the **Stage** is, in the **Stage plan**; the engine's own systems decide how it is built.
- The **Design sample** gives the **Design sheet**'s values at given moments of the **Score**.
- A **Director** plays one **Show** at a time on one **Stage**; the **Show** follows one **Score** at a time, that of the **Track** that plays.
- The **Desk** plays what is on, the **Opening** and then the **Score**, as **Playback**; what the **Director** sets goes into the **Programmer**, which wins channel by channel until a **Release**.
- A **Director** drives a **Stage** only where both hold one **API version**.
- A **Fixture** has one **Mounting** and one **Carrier**; its **Pan** and **Tilt** turn in the frame they set.
- A **Track** has one **Music**, which holds its **Grid**, its **Onsets** and its **Energy**; a **Track**'s **Score** lays **Clips** on **Lanes** at the **Grid**'s beats.
- A **Score** is made of **Acts**; in the built-in one an **Act** is made of **Phrases**, and each **Phrase** opens with a main **Look** and carries one **Cue**.
- A **Look** changes what the **Stage** shows, never where a person watches it from: a **View** is the watcher's choice, and its **Image** is the camera's.
- The **Generator** builds the **Stage**; a **Show** only plays on what it built.
- The **Stage** and the **Launcher** each have **Versions** and a **Version list** of their own, and the **Launcher** reads both lists.
- An **Update** and a **Refused Version** are the **Stage**'s or the **Launcher**'s; a **Working Version** is only ever the **Stage**'s.
- An **Update** ends in a **Version** in use or in a **Refused Version**, and the **Version** before it then stays in use.

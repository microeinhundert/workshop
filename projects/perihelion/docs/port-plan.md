# Perihelion port: how the work splits into packages

The working plan of the port (issue #2317 and its sub-issues): what the original holds, the architecture it is carried into, and the packages that agents build against fixed interfaces. Line numbers refer to the original, `apps/stage/reference/Perihelion.html`. Each recommendation of section 4 is adopted; a decision that changes while building is changed here in the same pull request.

## 0. Findings that change the brief

- **Counts that correct the research note:**
  - There are **384 fixtures**, not about 220:
    - group 0, apron: 55 (65 slots minus the 10 that fall on pyro positions)
    - group 1, high rear row: 65
    - group 2, rails: 7×7 = 49
    - group 3, side ladders: 2×13 = 26
    - group 4, back row: 29
    - groups 5–8, flown battens: 20 battens × 8 = 160
  - The rest:

| Item                                                          | Count                                                                                                                        |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Laser rays                                                    | 88 (2 × (26+9+9))                                                                                                            |
| Crowd instances (from running the original's random sequence) | 7,198 in 120 variant meshes: 4,049 mid (variants 0–47), 568 near (48–95), 2,581 far (96–119); 11 slots skipped for the aisle |
| Hoist cables                                                  | 54                                                                                                                           |
| Trusses in the main scene                                     | 64 (plus 3 in the solo set)                                                                                                  |
| Pyro nozzles                                                  | 10, with 32 sparks each                                                                                                      |
| CO2 jets                                                      | 6                                                                                                                            |
| Dust motes                                                    | 79,000                                                                                                                       |

- **`beamMat` (1602–1608) is never drawn.** The beam geometry only defines a draw group for material 1 (line 1679). The visible beams are the `volumeMaterial` cones (1996–2073). Do not port `beamMat`.
- **The random sequence must be reproduced exactly.** The original seeds a Park–Miller generator with 8391 (line 15) and draws from it in this order:

| Step                   | Random calls                                   | Line |
| ---------------------- | ---------------------------------------------- | ---- |
| Crowd layout           | 0 to 50,407 (7 per dancer, 2 per skipped slot) | 1077 |
| A deliberate skip      | 16,821 calls                                   | 1087 |
| Dancer arms            | 67,229 to 68,108 (880 calls)                   | 1048 |
| Vapor 3D texture (64³) | from 68,109                                    | 1228 |
| Dust (×3 per mote)     | from 330,253                                   | 1725 |

Give `FOriginalRandom` a jump-ahead (multiplier 16807 raised to the power n, modulo 2³¹−1) and these start indices as constants, so no package waits on another's sequence.

- **Colour.** `Color.set(hex)` converts sRGB to linear, because three.js colour management is on. The palette, gel and laser hex values must go through `FLinearColor::FromSRGBColor`. Number literals in the GLSL are already linear and stay as written.
- **The runtime module's loading phase.** `AddShaderSourceDirectoryMapping` must run in the `PostConfigInit` phase, so the `.uproject` loads `Perihelion` there.
- **Winding.** Converting a direction as (−z, x, y) has determinant −1. Unreal computes a face normal as (c−a)×(b−a), which then matches the converted normal. So the three.js index order should be kept, and package A pins this down with a test.
- **Rotations.** Converted rotations are `Rotation(q) = FQuat(q.Z, −q.X, −q.Y, q.W)` and scales are `Scale(s) = (s.Z, s.X, s.Y)`. Check case: a 90° turn about the original's +Y carries `Direction(x̂)` to Unreal's (1,0,0).
- **The original's script** is vendored at `apps/stage/reference/Perihelion.html`. It is a module, so nothing in it is reachable as a global. Reference frames can only be driven through the page's controls: Space pauses, ArrowRight jumps to the next act, 1–8 pick the view, and T, P, A, M jump to set times.
- **Golden numbers.** Decode line 10's data URL into the scratchpad and run the original's builders and score in Node. That gives the numbers the Specs hard-code, and each Spec should name the command that produced them.

## 1. Inventory of the original (metres, three.js axes)

### (a) Geometry kernel

| Lines     | Helper                                 | What the port must reproduce                                                                                                                                                                                                                                                                                                                                                                            |
| --------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 15        | `rand`                                 | Park–Miller generator, seed 8391                                                                                                                                                                                                                                                                                                                                                                        |
| 26–34     | `mat`, `mesh`, `box`, `panel`          | Shader materials are double-sided; additive ones blend additively and write no depth. `panel` is a `PlaneGeometry` in the XY plane facing +Z, scaled by (a,b,1). `box` is a unit cube scaled.                                                                                                                                                                                                           |
| 234–247   | `bevel(a,b,c,r,steps=3)`               | A `BoxGeometry` with 2·steps+1 segments per axis; each vertex is pushed onto a sphere of radius r around a clamped core, and its normal becomes the direction from the core. Vertices are duplicated per face.                                                                                                                                                                                          |
| 248–265   | `assembly()`                           | `add(g,k,x,y,z,rx,ry,rz)` rotates X, then Y, then Z, then translates, and records finish id k per vertex. `pad` is `bevel` when r>0, otherwise a box. `drum(r,h,k,rot,seg=24)` is a closed cylinder turned by `rot` about X. `rod(from,to,r,k=1,seg=8)` is an open cylinder turned from Y onto the from→to direction and centred between the ends. `done()` writes position, normal, uv and `finishId`. |
| 486–513   | `tubeBatch` and `truss(y,z,width,x)`   | Chords at y=±.26, z=±.28, radius .036. `ceil(width)` bays per side: a face diagonal (r .019), a top/bottom diagonal on even bays (r .017), a vertical every third bay (r .021). Drawn as screen-space strips (`tubeMat`).                                                                                                                                                                               |
| 1313–1322 | `contour(rings,parent,mat,depth,fold)` | A 48-segment lathe; the radius is multiplied by 1 + fold·(sin(9θ+4y) + .44 sin(17θ−9y) + .55 sin(57y+3 sin 4θ)), z by `depth`, then `computeVertexNormals`.                                                                                                                                                                                                                                             |

Three.js primitives used: Box with face groups (+x, −x, +y, −y, +z, −z; the booth uses group 2), Cylinder, Sphere (with partial phi/theta), Torus, Lathe, Tube (`CatmullRomCurve3`, centripetal, arc-length sampled with 200 divisions, Frenet frames), Extrude (a `Shape` of quadratic and Bézier curves, bevel), Plane, and `SplineCurve.getPoints`. The port reproduces three.js vertex order, UVs and normals, and may raise segment counts.

### (b) Rigid assemblies

Lines; positions in the original's metres; what moves them.

- **LED wall and wings.**
  - Wall: 89, frame 633. A 26×17 panel centred at (0, 10, −16.9), plus 7 floor pads (634).
  - Wings: 90 and 635–643. Five per side at x = s(15.6+4.9i), z = −16.7+2.35i, width 4.35, height 16.9−.8i.
  - Each wing has a frame and a tower: `truss(10, z−.19, 18, x+2.47s)` turned 90° about z and scaled (1, .72, .68), with a foot pad, shelves at heights 4/8/12/16 and a riser pad.
- **`displayFrame`** (622–632): a backing pad, edge rods, and vertical and horizontal ribs every metre. It uses `finishMat` in the scene and `rigMat` when hung on a batten.
- **Hung trusses.**
  - `hangBar(19, −8, 82)`, `hangBar(20.3, −13.7, 66)`, and a ground truss `truss(1.3, 1, 80)` (564).
  - Roof trusses: 11 at y 23, z = 2+8i for i = −2…8, width 96 (571).
- **Rigging hardware.** `carrier`, `pick`, `hangBar` and `suspend` (514–553) all feed the merged steel mesh (`steel`, drawn at 1720 with `rigMat`).
  - `suspend(r, top)` puts hoist pins at x = ±4.
  - `tension` (555–563) re-aims each of the 54 cables every frame, from the batten's pin to its roof anchor at y 22.34.
- **Rails** (565–568, moved at 2355): 7 trusses at x = 10i, z = 2.4−1.75|i|, width 9. Each has an LED strip (0, .72, .3) of 8.95×.8 with a frame.
  - Height: y = 17.6+1.45 sin(.196b + .95|i−3|).
  - Roll: z rotation .095 sin(.196b + i), where i is the index 0…6 here.
- **Flown battens** (646–678): 4 banks at z = 8+18·bank; offsets [5,15,25] on even banks and [10,20] on odd ones; both sides; width 9 at base y 16.
  - Each has two mirrored frames (±.55), ribbon panels at z ±.56 (8.96×.98 at y .15), `suspend(.78)` and plates.
  - Motion: `fly` and `dropCue` (679–714). The pose table is crown, fold and arch, with signs, a 192-beat cycle and smootherstep blends. The drops fall at beats 32–61, 87–106 (ripple) and 144–186, each shifted per bank.
- **PA** (572–617): 60 instanced cabinets (1.52×.553×1.02).
  - 4 arrays at s·{13.35, 28.5}, top at y 17, z 3.
  - Splay of cabinet i: .67(i/14)³; spacing .603.
  - Per-pair link rods, and a hang bumper with Catmull-Rom cables at (sx, 17.36, 3).
- **Platform** (618–620): `box(0, .73, −6, 83, 1.479, 23)` in black.
  - Booth block `bevel(9, 2, 1.33, .047)` at (0, 2.4, .635) and a booth LED panel at (0, 2.37, 1.32) of 8.9×1.87.
  - `setBack` moves everything added after line 618 back by 3 m in z, the booth included.
- **Front of stage.**
  - Fascia and trim: 715–724.
  - Pit units (grille finish): 40 at x = 2j−39, z 5.08 (725–740).
  - Barricades: 54 at x = (j−26.5)·1.18, z 6.51 (742–755).
  - Looms: 4 runs of 161 nodes with 520 segments, plus 2 leads and a pad at each of the 55 apron slots (758–774).
  - Stairs: 2 at (±5.63, 0, −3), 6 treads (775–804).
  - Risers: 3 tiers at z = −9.85−2.49j, width 46−5j, height .42(j+1), from y 1.47, each with an edge-light strip (806–816).
  - Deck edge rods at x = ±7.6 and ±18.3 (817–824).
- **Hall.**
  - Floor `box(0, −.12, 26.8125, 94, .24, 93.625)`; rake from z 49 to 72.625 with slope .076, width 64; back wall at z 72.905 (1107–1111).
  - Balcony bands: 3 levels at y 4+4j with strips (1113–1116).
  - Side walls: x ±33, 93.625×25 (1127).
  - Spine LEDs: x ±{6, 18, 30}, y 22.255, 41.96 long (1136–1139).
  - Ceiling plane at y 24 (1140).
  - Roof: 11 girders at x = 6j; 240 diagonal rods (r .085, z = 8k for k = −2…9); 17 wall columns per side at z = 1+5.25j (1150–1172).
- **Wing baffles** (1178–1184): 3 at z = −12+6.8j, y = 18.9+1.67j, 65×2.56, each on a `hangBar`. They show only in acts 4 and 5.
- **Washes** (1202–1216): 6 trusses at z = [17, 31, 39, 49, 57, 69], y = 14.9+.74·min(j,2), width 21+1.1·min(j,2)+2.8·max(0,j−2). Each has 2 canopy strips; 3 curtains for j<3 and 1 for j≥3, 12 in all.
- **CO2 nozzles** (1283–1290): at x ±{3.65, 8.35, 16.3}, y 1.47, z 5.14.
- **Pyro jets** (1810–1816): at x ±{6, 13.2, 15.6, 20.4, 25.2}, y 1.63, z 5.3.
- **Booth set** (1361–1601, all moved −3 in z):
  - Players at x ±.476 and ±.958, scaled (.835, 1, .94); the outer pair carries red rails (finish 11).
  - Console at (0, 3.47, .43); edge rail; desk and booth boxes, with `worktop` on the +Y face only.
  - Two monitor stacks at (±1.78, 2.447, −.79), aimed at the DJ, 3 cabinets each.
  - Skirt (110×24 segments, cloth displacement) and accessories.
- **Fixture heads.**
  - `rigParts` (267–293): base, fork and body; the body is a 36-segment lathe.
  - `precisionUnit` (309–370): the "hero" version; lathe of 88 segments over 78 spline points, 32 fins, rings, bolts.
  - Clamp `bracket` (294–306).
  - Mounts (1610–1633): groups 0 and 4 get a steel base pad; groups 1, 2, 3 and 5–8 get a clamp rotated by π.
  - Ladders: 2 masts at x ±22.96, fixture heights y = 2.4+1.067i, with shelves.
- **Laser projectors** (1643–1717): 3 banks, mirrored.

| Bank | x     | y     | z   | Rays | Mount                         |
| ---- | ----- | ----- | --- | ---- | ----------------------------- |
| 0    | ±8.4  | 4.7   | 1.8 | 26   | stand truss                   |
| 1    | ±21.9 | 9.75  | 1   | 9    | cantilever from the side mast |
| 2    | ±13.9 | 19.61 | −8  | 9    | hung (upper)                  |

### (c) Materials

**`finishMat` (118–233), by `finishId`:**

| Id  | Finish              | Notes                                                                                    |
| --- | ------------------- | ---------------------------------------------------------------------------------------- |
| 0   | Coated body         | k .24, roughness .32                                                                     |
| 1   | Machined trim       | metallic, f0 (.52, .56, .63), roughness .155                                             |
| 2   | Matte               | roughness .54                                                                            |
| 3   | Perforated grille   | cells 88×32                                                                              |
| 4   | Lit control, cyan   |                                                                                          |
| 5   | Lit control, amber  |                                                                                          |
| 6   | Lit control, green  |                                                                                          |
| 7   | Stage-tinted marker |                                                                                          |
| 8   | Lens glass          | coat, iris, rings, `lensLoss`; in acts 4–5 an iris appears except on some apron fixtures |
| 9   | Waveform screen     |                                                                                          |
| 10  | Meter bars          |                                                                                          |
| 11  | Red anodised        |                                                                                          |
| 12  | Brushed aluminium   |                                                                                          |
| 13  | Dark composite      |                                                                                          |
| 14  | Fine grille         | cells 141×130                                                                            |
| 15  | Brass               |                                                                                          |

- Ids 8–10 count as glass, 1, 12 and 15 as metal trim, 2, 3 and 14 as matte.
- Reflections come from a box-projected HDR probe (`reflectedHall`, 97–117), plus a `frontBars` term for the nearby battens and a glint from the jet line. Everything above y 18.5–22.4 is darkened.

**The other materials:**

| Material                | Lines      | What it is                                                         |
| ----------------------- | ---------- | ------------------------------------------------------------------ |
| `rigMat`                | 420–434    | Black rigging, hand-lit by beam cones (`rigLight`)                 |
| `tubeMat`               | 435–485    | Truss coverage strips                                              |
| `led`                   | 37–88      | Act looks 0–5, cue traces 1–6, diodes at 43 per metre, 0.5 m tiles |
| `ribbon`                | 647–664    | Flown battens                                                      |
| `edgeLight`             | 807        | Riser edges                                                        |
| `rubber`, `deck`        | 827–857    | Stage deck                                                         |
| `floorFinish`           | 1096       | Hall floor                                                         |
| `strip`                 | 1112       | Balcony strips                                                     |
| `wallMat`               | 1119       | Side walls                                                         |
| `spineLED`              | 1129       | Roof spines                                                        |
| ceiling                 | 1140–1149  | Roof underside spill                                               |
| `baffle`                | 1173       | Wing baffles                                                       |
| `canopy`, `washCurtain` | 1185–1201  | Washes                                                             |
| `backlight`             | 1217       | Glow panels                                                        |
| `haze`                  | 35         | Additive glow panels at 36, 825, 1117                              |
| `metal`                 | 91         | Solo set only                                                      |
| `people`                | 860–993    | Crowd                                                              |
| `skin`                  | 1298       | Performer                                                          |
| `fabric`                | 1427       | Performer clothes                                                  |
| `worktop`               | 1491       | Booth desk                                                         |
| `source`, `flare`       | 1711, 1801 | Laser apertures and fixture flares                                 |
| `black`, `dark`         | 32         | Plain unlit near-black                                             |

### (d) Light and volumes

| System                        | Lines                | What it does                                                                                                                                                             |
| ----------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Beam cones (`volumeMaterial`) | 1984–2073            | Analytic cone/ray intersection, 5 density samples, clipped by scene depth; radius .133 at the lamp. Light table rows: origin and length; direction and width; RGB×power. |
| Pools                         | 2074–2108            | Downward beams projected on the deck plane at y 1.476, kept within \|x\|<41 and −17.49<z<5.49                                                                            |
| Fixture flares                | 1801–1808, 2461–2469 | Billboards                                                                                                                                                               |
| Lasers                        | 1649–1680, 2477–2541 | Ray quads, reach clipped to the hall                                                                                                                                     |
| Dust                          | 1721–1791            | 79,000 points lit by every ray in the vertex shader. Its drift uses `airTime`, which advances with wall-clock time, so it is not deterministic.                          |
| CO2 jets                      | 1225–1290            | 36-step raymarch through the vapor texture. Shown in acts 4–5 while `t%7.5<4.4`; in act 5 only the two at x ±3.65.                                                       |
| Pyro                          | 1831–1962            | Fireball raymarch, 56 steps, in 10 boxes at y 1.84; 320 sparks. Fires at the start of each 16-beat phrase in acts 0 and 3.                                               |
| Hall haze                     | 2146–2177            | 12-step composite pass                                                                                                                                                   |
| Bloom                         | 2184–2195            | 5 half-resolution 3×3 levels                                                                                                                                             |
| Tone                          | 2197–2209            | Contrast scaled by peak, mix(.69, 1.14); bloom weights .123/.095/.063/.044/.029, scaled by 1−.24·fire; vignette .86; Narkowicz ACES fit; gamma 1/2.2                     |
| Finish                        | 2212–2249            | FXAA-like edge resolve and dither                                                                                                                                        |
| Probe                         | 2251–2277            | Captures the emitters every frame                                                                                                                                        |
| Render loop and resize        | 2278–2301            | MSAA 4×; resolution capped at 2560×1440 pixels; camera near .04, far 150                                                                                                 |

### (e) Crowd and performer

- **`dancer(key, near)`** (994–1074):
  - Tessellation: near variants use 28 sides, others 12, variants 96 and up use 8.
  - Parts: legs, torso with a build factor, neck, head, ears (only variants below 96), a hair shell in 9 styles (key mod 9), up to 2 arms with joints, a phone and its screen.
  - Vertex attributes: `surface` (0 cloth, 1 skin, 2 hair, 3 hand, 5 screen), `joint` (elbow xyz and weight), `shoulderX`.
- **Rows** (1075–1088): 81 rows × columns i = −44…44 at x = .69i and z = 7+.79j, with jitter, the aisle skipped, the rake height, a turn toward the stage, a random scale, and the variant group.
- **Animation** (864–916): from `seed`, `pace` and `drive` (hashes of the instance position). Half-time, full-time and listening responses; jumps are skipped in acts 1 and 4.
- **Surface shading** (917–993): jersey, skin and hair palettes, faces drawn as signed distances, phone screens.
- **Performer.** The DJ group sits at (0, 3.41, −3.215) once moved back. The torso and head (`headRig` at y .445) are built from contours, ovals and 36 hair locks.
  - `perform(b, act)` (1461–1490): nodding, groove and a cheer window at beats 12.4–22.3 (none in act 1); a two-bone arm IK with segments .32 and .29, reach capped at .609, and a pole vector.

### (f) The score: `show(t)` (2335–2542)

- **Timing.** b = t·128/60; t loops at 90 s, which is 192 beats.
  - `act = floor(b/32) % 6`; `hit = exp(−5·(b%1))`; `f = b%16`; `q = f−8`.
  - `cueMix = smootherstep(q, 0, 1.35) · (1 − smootherstep(q, 6.85, 8))`, where `smootherstep` is three.js's `MathUtils.smootherstep(x, min, max)`.
  - `answers[floor(b/16)]`: 12 rows of (aim, LED motif, backdrop gain, scanner, gel), at 2320–2333.
- **Palettes per act** (2348):
  - `ice`: 4abaff, 24eece, ff3f19, ffb054, ff9f48, ff65cf
  - `vio`: 6a22ff, 1252cd, b4043e, f21b45, 9056fa, b63bff
  - The solo view overrides them with b048ff and 4822ae.
- **Pyro.** `age = f·60/128`. It fires in acts 0 and 3 unless the view is Solo; `fire = smoothstep(age, 0, .19) · (1 − smoothstep(age, .54, 1.06))`.
- **Fixtures.** The per-group aim, length, width, power and colour are at 2359–2381; the flown banks at 2382–2418; the hand-off between rows at 2419–2424; the six cue aims at 2425–2451; then `shutter` (2306–2317) multiplies the power.

| Group        | Length | Width | Power factor    | Colour |
| ------------ | ------ | ----- | --------------- | ------ |
| 0, apron     | 32     | 1.72  | .88 × .58       | ice    |
| 1, high rear | 45     | 1.82  | .88 × .26       | vio    |
| 2, rails     | 39     | 1.75  | .59 × .35       | ice    |
| 3, ladders   | 45     | 1.44  | .29 × .54 × .45 | vio    |
| 4, back row  | 45     | 1.75  | .88 × .58       | vio    |

- The wash on rail 2 (i=0): length 23, width 5.1 + .73 cos(.63t).
- In acts 4–5 everything is off except: every second fixture of group 4, every third of group 0 (where i mod 3 = 1), the rail-2 wash (act 4 only), and every sixth of group 1.
- The fixture body is turned to the aim by `aimUnit` (378–391): yaw (pan) from atan2, tilt from asin, inverted fixtures rolled by π.
- `lensLoss = 1 − smoothstep(p, .002, .22)`.
- **Lasers.** The mode is `floor((b%32)/8)`. Power is 0 in acts 1, 4 and 5, 1.55 in act 2, 2.1 otherwise. The scanner cue (sheet, split or orbit) selects a bank. The base laser colour per act is 00ffac / ff1221 / ff8709.

**Views** (2351–2353). Pitch and yaw are three.js's YXZ Euler angles; FOV is vertical, in degrees, at 16:9.

| View      | Position                                    | Pitch      | Yaw         | FOV                |
| --------- | ------------------------------------------- | ---------- | ----------- | ------------------ |
| Floor     | (0, 2.58, 34); in acts 4–5 (17.3, 2.25, 32) | .205; .245 | 0; .754     | 54; 65             |
| In crowd  | (0, 1.67, 27)                               | .24        | 0           | 54; 65 in acts 4–5 |
| Crane     | (13 sin .17t, 10+3 cos .23t, 42)            | .005       | atan2(x, z) | 54; 65             |
| Booth     | (0, 4.995, −5.84)                           | −.169      | π           | 59                 |
| Solo      | (0, 3.55, 16)                               | .188       | 0           | 54                 |
| Stage     | (11.11, 2.35, 5.69)                         | −.199      | 1.324       | 53                 |
| Hall      | (−12.6, 8.32, −12.1)                        | −.114      | π+.52       | 61                 |
| Front row | (0, 1.78, 5.76)                             | −.105      | π           | 68                 |

- Zoom divides tan(fov/2). Solo is a separate scene (2109–2140): its own deck, a bar truss turned .27, one hero unit, a violet spot and thin fog.
- Reachable reference times: the Cue chain from a pause gives 1.25, 16.25, 31.25, 46.25, 61.25 and 76.25 s; T gives 16.5 s and P gives 45.46 s.

## 2. Target architecture

**Runtime `Source/Perihelion/`.** Public headers are frozen by package A; the column says which package writes the matching `.cpp`.

| Header             | Interface                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Implemented by |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `StageSpace.h`     | `Direction`, `Position`, plus new `Rotation(FQuat)`, `Scale(FVector)`, `Transform(FTransform)`                                                                                                                                                                                                                                                                                                                                                                                                     | A              |
| `OriginalRandom.h` | `FOriginalRandom{ explicit FOriginalRandom(int64 Calls=0); double Next(); void Skip(int64); int64 Calls() const; }`; `RandomSchedule::{CrowdLayout=0, Dancers=67229, Vapor=68109, Dust=330253}`                                                                                                                                                                                                                                                                                                    | A              |
| `ShowFrame.h`      | Plain structs in original units: `FShowState{Seconds, Beat, Act, Hit, Fire, CueMix, CueLook, CueDim, Ice, Violet, Gel, Answer, PyroAge, bIsPyroBurning, bAreSparksVisible, bAreWingsVisible, CloudMask, bIsIsolated}`; `FFixtureState{Origin, Aim, Length, Width, Color, Power, LensLoss, bIsInverted, Roll}`; `FLaserRay`; `FLaserAperture{Color, Level}`; `FBattenPose{Position, Roll, Drop}`; `FShowFrame{Show, Rails[7], Flown[20], Fixtures[384], Lasers[88], Apertures[6]}`; count constants | header only    |
| `RigLayout.h`      | `FFixtureSlot{Group, Index (double: flown indices are halves), X, LocalPosition, EParent, ParentIndex}`, `FFlownBatten`, `FRail`, `FLaserBank`; `FixtureSlots()`, `FlownBattens()`, `Rails()`, `LaserBanks()`                                                                                                                                                                                                                                                                                      | D              |
| `Score.h`          | `StateAt(double Seconds, bool bIsIsolated)`, `FrameFrom(const FShowState&)`, `FrameAt(double)`, `Shutter(Beat, Group, X, Index)`, `DropAt(Beat, Bank)`, `FlownPoseAt`, `RailPoseAt`, `FixtureAt(State, Slot, const FBattenPose*)`, `LaserRayAt(State, Bank, Side, Ray)`                                                                                                                                                                                                                            | D              |
| `Views.h`          | `UENUM EPerihelionView{Floor, InCrowd, Crane, Booth, Solo, Stage, Hall, FrontRow}`; `Views::At(View, Act, Seconds, Zoom, Yaw, Pitch) → FViewPose{Position, Yaw, Pitch, VerticalFieldOfView}`; `ToUnreal(Pose, Aspect) → FMinimalViewInfo`                                                                                                                                                                                                                                                          | G              |
| `StagePart.h`      | `UCLASS(Abstract) UPerihelionStagePart : USceneComponent { virtual void Assemble(); virtual void ApplyFrame(const Perihelion::FShowFrame&); }`. The stage creates every concrete subclass found by `GetDerivedClasses`, sorted by name, so no shared composition file is needed.                                                                                                                                                                                                                   | A              |
| `StageAssets.h`    | Every generated asset's name as a constant, and `MeshPath`, `MaterialPath`, `TexturePath` (`/Game/Generated/<Kind>/<Name>`), `MapPath=/Game/Maps/Stage`                                                                                                                                                                                                                                                                                                                                            | A              |
| `ShowParameters.h` | Names of the parameter collection's fields; `PushToCollection(UWorld*, const FShowState&)`                                                                                                                                                                                                                                                                                                                                                                                                         | A              |

**Parameter collection `MPC_Show`.**

- Scalars: `Time`, `Beat`, `Hit`, `Fire`, `Act`, `CueMix`, `CueLook`, `CueDim`, `PyroAge`, `AirTime` (equal to `Time`, so dust is deterministic) and `Isolated`.
- Vectors: `Ice` and `Violet`.

**Per-instance custom data:**

| Component    | Floats                                                       |
| ------------ | ------------------------------------------------------------ |
| Fixture body | [0–2] lens emission RGB, [3] `LensLoss`                      |
| Beam cone    | [0–2] flux RGB, [3] length, [4] end width                    |
| Laser        | [0–2] RGB, [3] reach                                         |
| Flare        | [0–2] colour                                                 |
| Crowd        | [0] original x, [1] original z (so the hashes match exactly) |
| Pyro, steam  | [0] original x                                               |

**Vertex channels:**

- Finish meshes: UV0 is three.js's uv, UV1.x the finish id.
- Crowd: UV0 the screen uv, UV1 = (surface, `shoulderX`), UV2 = joint.xy, UV3 = joint.zw.

**Private folders:** `Venue/` (B), `Score/` (D), `Lighting/` (E), `Crowd/` (F), `Stage/` (G), `Tests/`.

**Editor `Source/PerihelionEditor/Private/`:**

- `Kernel/` (A):
  - `OriginalGeometry` (positions, normals, uvs, indices and groups in metres; `RotateX/Y/Z`, `Translate`, `Scale`, `ApplyQuaternion`).
  - `ThreePrimitives`: `Box`, `Bevel`, `Cylinder`, `Sphere`, `Torus`, `Lathe`, `Tube(FCatmullRomCurve3…)`, `Extrude(FShape2d, FExtrudeOptions)`, `Plane`, `SplinePoints`.
  - `MeshAssembly`: `Add(Geometry, EFinish, Position, RotationXYZ)`, `Pad`, `Drum`, `Rod`, `Append`, `Done() → FMeshDescription`. `Done()` converts through `StageSpace` and makes one polygon group per finish. It takes an `FTessellation{RadialScale=4, MinimumRadial=12, BevelStepScale=2}` with a `Literal()` mode for tests.
  - `MeshAssetWriter`: `WriteStaticMesh(Context, Name, Description, Slots, FMeshAssetSettings{bIsNanite, bKeepsEveryTriangle (fallback and ray-tracing proxy at 100 % of triangles), MaxWorldPositionOffset})`. It calls `BuildFromMeshDescriptions` with `bUseHashAsGuid`, then saves. A missing slot material falls back to a default with a warning.
  - `MaterialAssetWriter`: `WriteMaterial(FMaterialSpec{Domain, Blend, ShadingModel, bIsTwoSided, Usages, Include, Outputs, Inputs})`. Every Custom node automatically gets the show inputs from `MPC_Show`. Also `WriteMaterialInstance`.
  - `GeneratorContext`, and `GeneratorStep` with a registrar macro and orders: ShowCollection 100, Materials 200, Meshes 300, Crowd 400, Textures 500, Map 900.
  - `ShowCollectionStep`.
  - The commandlet runs the registered steps in order, accepts `-Only=<Step>`, and returns 1 on any failure.
- `Venue/` (B), `Surfaces/` (C), `Lighting/` (E), `Crowd/` (F), `Map/` (G).

**Shaders:**

| Package | Files                                                                                                                                                                                                           |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A       | `PerihelionCommon.ush` (`hash`, `n`, `fb`, `resolved`, and a derivative-free `PixelFootprint(DistanceToCamera)`), `StageSpace.ush` (`OriginalFromWorld`, `OriginalNormal`), `ShowState.ush` (`FPerihelionShow`) |
| C       | `StageFinish.ush`, `StageLed.ush`, `StageScreens.ush`, `StageSurfaces.ush`                                                                                                                                      |
| E       | `StageBeam.ush`, `StageLaser.ush`, `StageFlare.ush`, `StageAir.ush`, `StagePyro.ush`, `StageSteam.ush`, `StageDust.ush`, `StageHaze.ush`, `StageGrade.ush`                                                      |
| F       | `CrowdMotion.ush`, `CrowdSurface.ush`, `PerformerSurface.ush`                                                                                                                                                   |

**Remote Control surface (package G), on `APerihelionStage`.** Each command structure gets its own header.

- `SetTransport(FPerihelionTransport{Seconds, bIsPlaying, Rate})`
- `SetControl(FPerihelionControl{Source: Score or Remote})`
- `SetShow(FPerihelionShowParameters)`: a whole `FShowState`; the score's per-fixture logic still applies to it.
- `SetFixtures(FPerihelionFixtureFrame{TArray<FPerihelionFixture{Index, Aim, Color, Power, Width, Length}>})`
- `SetLasers(FPerihelionLaserFrame)`
- `SetView(FPerihelionViewCommand{View, Yaw, Pitch, Zoom})`
- `Cue(FPerihelionCueCommand)`: jumps to the next act, to `(floor(t/15)+1)%6·15+1.25` as the original's Cue button does.
- `GetState() → FPerihelionStageState`
- Read-only properties: `Seconds`, `View`, `ControlSource`.
- Remote values are in the original's metres and axes.
- `Perihelion::FDirector` (plain C++) chooses between the score and remote control.
- The command line takes `-PerihelionTime=`, `-PerihelionView=` and `-PerihelionPaused`, so captures are deterministic.

## 3. Work packages

**Order:** A lands first and alone. B, C, D, F and G then run in parallel. E can run in parallel too, since it consumes only frozen headers and asset names. H's harness for the original starts right after A; its comparison runs last.

### Package A: Foundation (#2342)

- **Owns:** `.uproject` (the `PostConfigInit` loading phase), both `.Build.cs` with every module dependency (UnrealEd, MeshDescription, StaticMeshDescription, MaterialEditor, AssetRegistry, AssetTools, RenderCore), all frozen Public headers and their A-side `.cpp`, `PerihelionModule.cpp`, `Kernel/*`, the commandlet, A's shaders
- **Lines to port:** 14–34, 234–265, 486–513, plus three.js primitive conventions
- **Done when:** Specs: `Perihelion.StageSpace` (rotation and scale cases); `Perihelion.OriginalRandom` (first value 141027537/2147483647; `Skip` equals repeated `Next`); `Perihelion.ThreePrimitives` (vertex and index counts and bounds equal the Node-run three.js for each primitive and for `bevel`, in literal mode); `Perihelion.MeshAssembly` (finish groups, face-normal convention). `unreal:generate -Only=Probe` writes a Nanite mesh.

### Package B: Venue geometry (#2342)

- **Owns:** `Editor/Venue/*` (Trusses, FixtureHeads from `precisionUnit` plus clamp, Projectors, Nozzles, PyroJets, Hall, Roof, Steel, Platform, ScreenPlanes, Frames, Rails, Battens, Pa, FrontOfStage, Booth, Washes, SoloSet), `Runtime/Venue/VenueLayout` (pure placements), `VenuePart` (static parts, 27 moving batten roots, 54 cables re-aimed per frame, wings and curtains shown or hidden)
- **Lines to port:** 89–90, 267–370, 501–678 (646–678 geometry only), 715–824, 858, 1107–1116, 1127, 1136–1184, 1202–1216, 1283–1290, 1361–1426, 1491–1601 (geometry only), 1610–1633 (mounts), 1681–1720, 1810–1816, 2111–2118
- **Done when:** `Perihelion.VenueLayout`: LED wall frame at (0, 10, −16.9), 26.076×17.085; 11 roof trusses from z −14 to 66; 40 pit units, 54 barricades, 60 PA cabinets, 17 wall columns per side and the risers at the original's positions. `Perihelion.VenueMeshes`: Nanite on every opaque mesh; triangle counts at least literal. Captures: Hall and Stage views; Nanite visualisation.

### Package C: Surfaces and screens (#2343)

- **Owns:** `Editor/Surfaces/*` (16 finish instances under `M_Finish`; `M_Rig`, `M_Black`, `M_Led`, `M_Ribbon`, `M_EdgeLight`, `M_Strip`, `M_SpineLed`, `M_Ceiling`, `M_Canopy`, `M_WashCurtain`, `M_Baffle`, `M_Deck`, `M_Floor`, `M_Wall`, `M_Worktop`, `M_Metal`), C's shaders
- **Lines to port:** 37–88, 91, 118–233, 647–664, 807, 826–857, 1096–1106, 1112, 1119–1149, 1173–1201, 1491–1497
- **Done when:** `Perihelion.SurfaceMaterials`: all assets exist and compile on SM6 with no errors; the right usage flags. Captures: the LED wall in all 6 acts and all 6 cue looks, plus a zoomed Front row frame of the diode grid; wall colour visible on the crowd and deck.

### Package D: Score (#2344)

- **Owns:** `Runtime/Score/{Score, Fixtures, Lasers, Battens, RigLayout}.cpp` and their Specs
- **Lines to port:** 679–714, 1610–1648 (tables), 2306–2542 (minus camera and render)
- **Done when:** `Perihelion.Score`: `StateAt(16.5)` gives beat 35.2, act 1, answer 2 ("halo", motif 3, gain .07, gel 69ffdf), `CueMix` 0; same input gives an identical frame. `Perihelion.RigLayout`: 384 slots (55/65/49/26/29/160), 88 rays. `Perihelion.Fixtures`, `.Lasers`, `.Battens`: golden values from Node at 6 or more times.

### Package E: Show lighting and grade (#2344)

- **Owns:** `Runtime/Lighting/{RigPart, AtmospherePart, SoloPart}`, `Editor/Lighting/*` (effect meshes, effect materials, the `VT_Vapor` volume texture, the grade), E's shaders, `DefaultEngine.ini` (map keys from `StageAssets`), `DefaultDeviceProfiles.ini`
- **Lines to port:** 35–36, 375–391, 1217–1281, 1634–1680, 1710–1808, 1817–2140, 2142–2301
- **Done when:** `Perihelion.RigPart`: 3 heads instancers with 384 instances each; 384 spot lights; each body's forward axis equals the converted aim. Captures of all 8 views with beams, pools, lasers, CO2, pyro and dust; Lumen and MegaLights cost recorded with `--perf`.

### Package F: Crowd and performer (#2345)

- **Owns:** `Runtime/Crowd/{CrowdLayout, CrowdPart, PerformerPose, PerformerPart}` with a `Perihelion.Crowd` console variable, `Editor/Crowd/{DancerMeshes, PerformerMeshes, CrowdMaterials}`, F's shaders
- **Lines to port:** 859–1088, 1293–1360, 1427–1490, 1503–1506
- **Done when:** `Perihelion.CrowdLayout`: 7,198 instances, 120 variants, 568 / 4,049 / 2,581 per tier; 50,408 random calls. `Perihelion.DancerMeshes`: 880 random calls from 67,229. `Perihelion.PerformerPose`: segment lengths .32 and .29, reach at most .609. Frame time measured with and without the crowd.

### Package G: Stage actor, director, Remote Control (#2346)

- **Owns:** `Public/PerihelionStage.h` and the command structures, `Stage/{PerihelionStage, Director, Views}.cpp`, `Editor/Map/StageMapStep.cpp` (a thin map with the stage actor), `DefaultRemoteControl.ini`, `DefaultGame.ini`, `docs/remote-control.md` (each control with type, range and unit), `apps/stage/README.md`
- **Lines to port:** 2303, 2351–2353, 2543–2550
- **Done when:** `Perihelion.Views`: Floor carries to (−3400, 0, 258) cm with a 54° vertical field of view. `Perihelion.Director`: control yields to remote and takes back. `Perihelion.PerihelionStage`: every function is `BlueprintCallable` with one struct parameter.

### Package H: Tools and comparison (#2347, the #2346 script)

- **Owns:** `apps/stage/package.json`, `src/app/cli.ts`, capture/remote/reference commands, `engine-runs.ts`, `capture-request.ts`, new `src/shared/api/{remote-control, reference-browser}.ts` and tests, a vendored `reference/Perihelion.html`, `docs/comparison.md`
- **Lines to port:** none
- **Done when:** `--view` and `--time` flags on capture; `unreal:remote` changes the running stage over HTTP and WebSocket; 8 views × 6 moments in both engines; frame times at 2560×1440 and 1920×1080 measured the same way (uncapped interval); results published.

**Port literally:**

- Every geometry parameter, and the random sequence.
- The score math, `fly` and `dropCue`, `shutter`, the answers table, laser modes and clipping, the view table.
- The LED, ribbon, screen and canopy shader math, using world coordinates converted back to the original's.
- The crowd's motion and surfaces; the pyro, CO2 and beam-cone raymarches (the beam density as the visual layer).

**Replace with engine features:**

| Original                                   | Replacement                                                                     | Look to keep                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Probe reflections and the `frontBars` term | Lumen hardware ray-traced reflections (try lighting mode 2 for the deck)        | Glossy wall and batten streaks on the deck and on chrome |
| `rigLight` and pools                       | Real spot lights with MegaLights and ray-traced shadows                         | Bright oval pools, lit truss edges                       |
| Hand lighting on skin and finishes         | Lit physically based materials                                                  | Dark hall, coloured rims                                 |
| Hall haze pass and dust lighting           | Exponential height fog with volumetric fog, lit through MegaLights' volume path | Bands of haze light                                      |
| Bloom, tone and finish passes              | Manual exposure, ACES filmic, standard bloom, TSR                               | The original's contrast and glow                         |

## 4. Decisions

1. **Fixture detail level.** Use the hero `precisionUnit` for all 384 heads and drop the 12-unit swap. Heads use Nanite with automatic fallback. Trusses, rods, steel, frames, stairs and barricades get Nanite fallback and ray-tracing proxies at 100 % of triangles, with 12–16-sided chords.
2. **Crowd tessellation.** Build all 120 variants at near tessellation (28 sides, 12 steps, hair 40×12). Keep the original's `key<96` feature gates and its random order.
   - Nanite, with world position offset limited to about 50 cm.
   - Ray tracing sees the rest pose.
   - Normals are rebuilt per pixel by re-evaluating the pose from the pre-offset local position, because Nanite has no interpolated deformed normals.
3. **Finish ids.** Map them to polygon groups and from there to material slots: 16 instances under `M_Finish`, with the id also copied to UV1.x. This beats branching on vertex colour in one material.
4. **Moving parts.**
   - Battens: one scene component per batten, set each tick.
   - Heads: 3 Nanite instancers updated in one batch per frame, with custom data.
   - 384 movable spot lights.
   - Cones and lasers: translucent, non-Nanite instancers.
   - If MegaLights is unstable on Metal: only the 12 lights nearest the view are shadowed, the rest light the fog only.
5. **Screen-space derivatives.** No `ddx`/`fwidth` in Custom HLSL on Nanite materials, because Nanite shades in compute on Metal; use `PixelFootprint` instead. Screens, deck, floor, walls and ceiling are non-Nanite planes, so their derivatives stay valid. LED coordinates go through `OriginalFromWorld` in the shader.
6. **Exposure and grade.**
   - Manual exposure with physical-camera exposure off, and a bias chosen so that an emissive 1.0 reads 1.0 before the tonemapper (check with a probe patch). Light units are scaled into that space by one constant.
   - Tonemapper `ExpandGamut=0` and `BlueCorrection=0`; vignette and bloom tints (Bloom1–5) derived from the original's weights.
   - The peak-based contrast goes in a post-process material before bloom.
   - The fallback is to replace the tonemapper with a port of the tone pass.
7. **Beams counted twice.** The volumetric scattering from real lights and the analytic cones together will be too bright. Start the cones at about 0.6 of their gain and tune both by capture.
8. **Solo view.** Build the solo set in the same map at an offset, and hide the main stage parts while the view is isolated.
9. **Remote Control preset.** Issue #2346 asks for a preset, but ADR 0037 says one stage object with no preset. Make the stage actor the director object and record that in an ADR.
10. **Vendor the original.** Copy `Perihelion.html` into the repository so the reference harness and the line citations can be reproduced. It is 1.3 MB, MIT-licensed, with its notice included.
11. **Determinism.** Dust uses show time instead of wall-clock time, and the transport is set from the command line.

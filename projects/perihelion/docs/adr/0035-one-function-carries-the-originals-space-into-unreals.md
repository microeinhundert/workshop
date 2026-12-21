# One function carries the original's space into Unreal's

- Status: accepted, amended by [0038](0038-the-original-is-the-design-reference-and-the-stage-is-built-with-the-engines-own-systems.md) (the frame is the stage plan's, angles are degrees)
- Date: 2026-12-20
- Issue: #2341 (spec #2317)

## Context

The original three.js scene measures in metres with Y up and right-handed axes, the audience toward +Z and the LED wall upstage at negative Z. Unreal measures in centimetres with Z up and left-handed axes. The stage must look the same, so every one of the original's hundreds of positions, sizes and directions has to land where the original puts it, and a reader comparing the C++ with the original's source must find the same numbers.

## Decision

Code keeps the original's values, in metres and in its axes, and passes each through `Perihelion::StageSpace` (`Source/Perihelion/Public/StageSpace.h`), which alone knows the mapping:

- `Direction(v)` is `(-v.z, v.x, v.y)`: the audience looks along +X at the stage, house right (the audience's right) is +Y and up is +Z. Swapping the axes flips the handedness, so no axis is mirrored.
- `Position(v)` is `Direction(v) × 100`.

Rotations and sizes are converted beside it, with the same axes, as the scene needs them.

## Considered options

- **Values converted by hand at each site.** Rejected: hundreds of hand conversions are hundreds of chances to mirror the stage, and the C++ would no longer show the original's numbers.
- **Keeping Y up by rotating a root actor.** Rejected: Unreal's lighting, physics and camera tools assume Z up, and every child would carry a rotation that hides its real orientation.
- **Mirroring X instead of swapping axes.** Rejected: it keeps the original's left-right but turns the audience's view around, so house right would no longer be the audience's right.

## Consequences

- An Automation spec (`Perihelion.StageSpace`) holds the mapping to fixed points of the original (the LED wall upstage at 16.9 m) and to its handedness.
- A value written in Unreal's space directly is a review finding.
- Amended by 0038 (2026-12-20): the frame `StageSpace` converts from is the **stage plan's** (metres; x across the stage to the audience's right, y up, z toward the audience, as above), the frame the design sheet writes every measurement in, not the original's as code to be compared line by line. A design measurement is converted to Unreal's world once, through `StageSpace`; angles at the stage's API (a fixture's pan and tilt, a rail's roll, a View's yaw and pitch, a beam's zoom) are degrees, and a rotation is built from them in Unreal's types (`FRotator`, `FQuat`) rather than read as a three.js quaternion or Euler order. The Spec holds the mapping to fixed points of the design (the LED wall 16.9 m upstage) and to its handedness.

#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * The lighting plot: every moving head, rail, flown batten and laser projector of the rig and where it is mounted. Positions are metres in the stage plan's frame: x across the stage (positive to
 * the audience's right), y up from the stage floor's datum, z from the LED wall toward the audience; `StageSpace` carries them into Unreal's world.
 */
namespace Perihelion
{
	/** A group of heads that the score programs together. */
	enum class EFixtureGroup : uint8
	{
		/** 55 heads standing along the stage lip, 1.2 m apart, between the pyro units. */
		Apron,

		/** 65 heads hung under the truss over the back of the stage, 1.2 m apart. */
		RearTruss,

		/** Seven heads under each of the seven rails, 1.29 m apart. */
		Rails,

		/** Thirteen heads on each of the two ladders at the stage's sides, 1.067 m apart, hung under their shelves. */
		Ladders,

		/** 29 heads standing on the floor behind the riser, 1.16 m apart. */
		BackRow,

		/** Eight heads under each flown batten of the front bank, 1.09 m apart. */
		FlownFront,

		/** The second bank's. */
		FlownSecond,

		/** The third bank's. */
		FlownThird,

		/** The rear bank's. */
		FlownRear,
	};

	/** How a head is mounted, which sets the frame its pan and tilt turn in. */
	enum class EMounting : uint8
	{
		/** Standing on its base: the base's axis points up, its +x across the stage toward +x. */
		Upright,

		/** Clamped under a truss: the base's axis points down, its +x toward -x; the head turns with the truss's tilt. */
		Hung,
	};

	/** What carries a head. */
	enum class ECarrier : uint8
	{
		/** The stage or a fixed truss: the head's position is in the stage plan. */
		Fixed,

		/** One of the motorised rails (`CarrierIndex` 0 to 6): the head's position is in the rail's frame. */
		Rail,

		/** One of the flown battens (`CarrierIndex` 0 to 19): the head's position is in the batten's frame. */
		FlownBatten,
	};

	/** One moving head of the plot. */
	struct FRigFixture
	{
		/** Its group. */
		EFixtureGroup Group = EFixtureGroup::Apron;

		/** Its place in its group's row, counted from the row's centre: whole numbers, halves on the flown battens (-3.5 to 3.5), 0 to 12 up a ladder. The chases run along it. */
		double Cell = 0.0;

		/** Where it hangs in its carrier's frame (the stage plan for a fixed head), metres: the point its base turns about. */
		FVector Position = FVector::ZeroVector;

		/** Where it hangs in the stage plan with its carrier at rest, metres. */
		FVector PlanPosition = FVector::ZeroVector;

		/** How it is mounted. */
		EMounting Mounting = EMounting::Upright;

		/** What carries it. */
		ECarrier Carrier = ECarrier::Fixed;

		/** Which rail or flown batten carries it; 0 for a fixed head. */
		int32 CarrierIndex = 0;
	};

	/** One motorised rail: a 9 m truss over the stage that the score raises, lowers and tilts. */
	struct FRail
	{
		/** Its index, 0 to 6, from the audience's left (-x). */
		int32 Index = 0;

		/** Its centre at its rest height, metres: x = 10 · (index - 3), y 17.6, z = 2.4 - 1.75 · |index - 3|. */
		FVector Position = FVector::ZeroVector;
	};

	/** One flown batten: a 9 m truss over the audience, carrying two ribbon screens and eight heads, that the score flies. */
	struct FFlownBatten
	{
		/** Its index, 0 to 19. */
		int32 Index = 0;

		/** Its bank, 0 to 3, from the stage toward the back of the hall. */
		int32 Bank = 0;

		/** Its side: -1 left of the centre line, +1 right. */
		int32 Side = 1;

		/** Its distance from the centre line, metres: 5, 15 or 25 on banks 0 and 2, 10 or 20 on banks 1 and 3. */
		double Offset = 0.0;

		/** Its centre at its trim height, metres: x = side · offset, y 16, z = 8 + 18 · bank. */
		FVector Position = FVector::ZeroVector;
	};

	/** One laser projector, facing the audience. */
	struct FLaserProjector
	{
		/** Its index, 0 to 5: the low pair, the wing pair, the upper pair, each left before right. */
		int32 Index = 0;

		/** Its pair: 0 low on stands beside the riser, 1 on the wings' masts, 2 hung high over the stage. */
		int32 Pair = 0;

		/** Its side: -1 left of the centre line, +1 right; a pair's fans mirror each other. */
		int32 Side = 1;

		/** Where its beams leave, metres. */
		FVector Aperture = FVector::ZeroVector;

		/** How many beams its fan holds: 26 on the low pair, 9 on the others. */
		int32 Beams = 0;

		/** The index of its first beam in `FShowFrame::LaserBeams`. */
		int32 FirstBeam = 0;
	};

	namespace RigLayout
	{
		/** How far under its truss's centre a hung head's pivot sits, metres. */
		inline constexpr double HangDrop = 0.83;

		/** The ladders' x, metres either side of the centre line. */
		inline constexpr double LadderX = 22.96;

		/** The pyro units' distances from the centre line, metres, one either side: the apron leaves out every head within .8 m of one. */
		inline constexpr double FlameUnitOffsets[] = {6.0, 13.2, 15.6, 20.4, 25.2};

		/** How far in front of its housing's centre (toward the audience) a laser projector's aperture sits, metres. */
		inline constexpr double LaserApertureDepth = 0.218;

		/** Every moving head, group by group in `EFixtureGroup` order, along each row from -x to +x (a ladder from the floor up, the audience's left one first), `FixtureCount` in all. */
		PERIHELION_API TConstArrayView<FRigFixture> Fixtures();

		/** Every rail, `RailCount` in all. */
		PERIHELION_API TConstArrayView<FRail> Rails();

		/** Every flown batten, bank by bank, offset by offset, side -1 before side +1, `FlownBattenCount` in all. */
		PERIHELION_API TConstArrayView<FFlownBatten> FlownBattens();

		/** Every laser projector, `LaserProjectorCount` in all. */
		PERIHELION_API TConstArrayView<FLaserProjector> LaserProjectors();

		/** The flown bank of a group, 0 to 3, or none for a group on the stage. */
		PERIHELION_API TOptional<int32> FlownBank(EFixtureGroup Group);

		/** A rail's or flown batten's state at rest: level at its height in the plot (`FRail::Position`, `FFlownBatten::Position`). */
		PERIHELION_API FTrussState RestState(ECarrier Carrier, int32 Index);

		/** A carrier's frame in the stage plan for a state: a rail or flown batten at its rest across the stage and along the hall, raised to the state's height and tilted by its tilt about z; the plan itself for a fixed one. */
		PERIHELION_API FTransform CarrierTransform(ECarrier Carrier, int32 Index, const FTrussState& State);
	}
}

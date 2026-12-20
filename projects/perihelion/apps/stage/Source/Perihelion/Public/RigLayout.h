#pragma once

#include "CoreMinimal.h"

/**
 * Where the rig's moving parts and fixtures sit in the original, before any motion: the slots the score fills and the stage parts place. Positions are the original's, in metres. Implemented by
 * package D (`Private/Score/RigLayout.cpp`).
 */
namespace Perihelion
{
	/** What a fixture hangs from, which decides the frame its local position is in. */
	enum class EFixtureParent : uint8
	{
		/** The stage itself: the local position is a world position. */
		Stage,

		/** One of the rails (`ParentIndex` 0 to 6). */
		Rail,

		/** One of the flown battens (`ParentIndex` 0 to 19). */
		FlownBatten,
	};

	/** One fixture's place in the rig, as the original's `fixture(x, y, z, i, group, parent)` (line 1610) records it. */
	struct FFixtureSlot
	{
		/** Its group, 0 to 8 (`FixtureGroupSizes`). */
		int32 Group = 0;

		/** Its index within the row, as the score reads it: whole for most groups, halves (-3.5 to 3.5) on the flown battens. */
		double Index = 0.0;

		/** Its x in the original's world at rest (its local x plus its parent's), which the score's chases read. */
		double X = 0.0;

		/** Its position in its parent's frame, metres. */
		FVector LocalPosition = FVector::ZeroVector;

		/** What it hangs from. */
		EFixtureParent Parent = EFixtureParent::Stage;

		/** Which rail or flown batten it hangs from; 0 on the stage. */
		int32 ParentIndex = 0;
	};

	/** One flown batten (line 667): a 9 m truss over the audience that the score flies. */
	struct FFlownBatten
	{
		/** Its bank, 0 to 3, from the stage back to the hall. */
		int32 Bank = 0;

		/** Its side, -1 for stage left of the centre line, +1 for stage right. */
		int32 Side = 1;

		/** Its distance from the centre line, metres. */
		double Offset = 0.0;

		/** Its position at rest, metres: `(Side · Offset, 16, 8 + 18 · Bank)`. */
		FVector Position = FVector::ZeroVector;
	};

	/** One rail (line 565): a 9 m truss over the stage that the score raises and rolls. */
	struct FRail
	{
		/** Its index, 0 to 6, from stage left. */
		int32 Index = 0;

		/** Its position at rest, metres: `(10 · (Index - 3), 17.6, 2.4 - 1.75 · |Index - 3|)`. */
		FVector Position = FVector::ZeroVector;
	};

	/** One mirrored pair of laser projectors (line 1641). */
	struct FLaserBank
	{
		/** Its index, 0 to 2. */
		int32 Index = 0;

		/** The projector of side +1, metres; side -1 mirrors x. */
		FVector Position = FVector::ZeroVector;

		/** The rays each projector of the pair casts. */
		int32 Rays = 0;
	};

	namespace RigLayout
	{
		/** Every fixture's slot, in the original's order of `beams` (groups 0 to 8), `FixtureCount` in all. */
		PERIHELION_API TConstArrayView<FFixtureSlot> FixtureSlots();

		/** Every flown batten, bank by bank, offset by offset, side -1 before side +1, `FlownBattenCount` in all. */
		PERIHELION_API TConstArrayView<FFlownBatten> FlownBattens();

		/** Every rail, `RailCount` in all. */
		PERIHELION_API TConstArrayView<FRail> Rails();

		/** Every laser bank, `LaserBankCount` in all. */
		PERIHELION_API TConstArrayView<FLaserBank> LaserBanks();
	}
}

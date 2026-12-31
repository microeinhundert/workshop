#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * The lighting plot: every moving head, rail, flown batten and laser projector of the rig and where it is mounted.
 * Positions are metres in the stage plan's frame: x across the stage (positive to the audience's right), y up from the
 * stage floor's datum, z from the LED wall toward the audience; `StageSpace` carries them into Unreal's world.
 */
namespace Perihelion
{
	/**
	 * A group of heads that the score programs together.
	 */
	enum class EFixtureGroup : uint8
	{
		/**
		 * 55 heads standing along the stage lip, 1.2 m apart, between the pyro units.
		 */
		Apron,

		/**
		 * 65 heads hung under the truss over the back of the stage, 1.2 m apart.
		 */
		RearTruss,

		/**
		 * Seven heads under each of the seven rails, 1.29 m apart.
		 */
		Rails,

		/**
		 * Thirteen heads on each of the two ladders at the stage's sides, 1.067 m apart, hung under their shelves.
		 */
		Ladders,

		/**
		 * 29 heads standing on the floor behind the riser, 1.16 m apart.
		 */
		BackRow,

		/**
		 * Eight heads under each flown batten of the front bank, 1.09 m apart.
		 */
		FlownFront,

		/**
		 * The second bank's.
		 */
		FlownSecond,

		/**
		 * The third bank's.
		 */
		FlownThird,

		/**
		 * The rear bank's.
		 */
		FlownRear,

		/**
		 * The heads of the gap columns (`FGapColumn`), hung at the
		 * ladders' pitch up the masts in the backdrop's ten gaps.
		 */
		GapColumns,
	};

	/**
	 * How a head or a laser projector is mounted, which sets the frame a head's pan and tilt turn in.
	 */
	enum class EMounting : uint8
	{
		/**
		 * Standing on its base: the base's axis points up, its +x across the stage toward +x.
		 */
		Upright,

		/**
		 * Clamped under a truss: the base's axis points down, its +x toward -x; the head turns with the truss's tilt.
		 */
		Hung,
	};

	/**
	 * The kinds of carrier.
	 */
	enum class ECarrierKind : uint8
	{
		/**
		 * The stage, the hall or a fixed truss: a place on it is in the stage plan.
		 */
		Fixed,

		/**
		 * One of the motorised rails: a place on it is in the rail's frame.
		 */
		Rail,

		/**
		 * One of the flown battens: a place on it is in the batten's frame.
		 */
		FlownBatten,
	};

	/**
	 * What a head, a screen, a truss or a hoist's cable stands or hangs on, and moves with.
	 */
	struct FCarrier
	{
		/**
		 * Its kind.
		 */
		ECarrierKind Kind = ECarrierKind::Fixed;

		/**
		 * Which rail (`FRail::Index`) or flown batten (`FFlownBatten::Index`) it is; 0 for a fixed one.
		 */
		int32 Index = 0;

		/**
		 * Whether two are the same carrier.
		 */
		bool operator==(const FCarrier& Other) const = default;
	};

	/**
	 * The carriers that move: every rail and every flown batten.
	 */
	inline constexpr int32 MovingCarrierCount = RailCount + FlownBattenCount;

	/**
	 * One moving head of the plot.
	 */
	struct FRigFixture
	{
		/**
		 * The row of the plot it is one of, by which the desk and a client name it.
		 */
		EFixtureGroup Group = EFixtureGroup::Apron;

		/**
		 * Its place in its group's row, counted from the row's centre: whole numbers, halves on
		 * the flown battens (-3.5 to 3.5), 0 to 12 up a ladder, and up a gap column its place
		 * from 0 at the floor (the projectors' places left out). The chases run along it.
		 */
		double Cell = 0.0;

		/**
		 * Where it hangs in its carrier's frame (the stage plan for
		 * a fixed head), metres: the point its base turns about.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * Where it hangs in the stage plan with its carrier at rest, metres.
		 */
		FVector PlanPosition = FVector::ZeroVector;

		/**
		 * How it is mounted.
		 */
		EMounting Mounting = EMounting::Upright;

		/**
		 * What carries it.
		 */
		FCarrier Carrier;
	};

	/**
	 * One motorised rail: a 9 m truss over the stage that the score raises, lowers and tilts.
	 */
	struct FRail
	{
		/**
		 * Its index, 0 to 6, from the audience's left (-x).
		 */
		int32 Index = 0;

		/**
		 * Its centre at its rest height, metres: x = 10 · (index - 3), y 17.6, z = 2.4 - 1.75 · |index - 3|.
		 */
		FVector Position = FVector::ZeroVector;
	};

	/**
	 * One flown batten: a 9 m truss over the audience, carrying
	 * two ribbon screens and eight heads, that the score flies.
	 */
	struct FFlownBatten
	{
		/**
		 * Its index, 0 to 19: bank by bank, and in each by pairs from the centre line out, the left one first.
		 */
		int32 Index = 0;

		/**
		 * Its bank, 0 to 3, from the stage toward the back of the hall.
		 */
		int32 Bank = 0;

		/**
		 * Its side: -1 left of the centre line, +1 right.
		 */
		int32 Side = 1;

		/**
		 * Its distance from the centre line, metres: 5, 15 or 25 on banks 0 and 2, 10 or 20 on banks 1 and 3.
		 */
		double Offset = 0.0;

		/**
		 * Its centre at its trim height, metres: x = side · offset, y 16, z = 8 + 18 · bank.
		 */
		FVector Position = FVector::ZeroVector;
	};

	/**
	 * A bank of laser projectors that the score programs together.
	 */
	enum class ELaserBank : uint8
	{
		/**
		 * The low pair on stands beside the riser.
		 */
		Low,

		/**
		 * The pair cantilevered from the ladders' masts.
		 */
		Wing,

		/**
		 * The pair hung under the front hang bar, high over the stage's front.
		 */
		Upper,

		/**
		 * Two in each gap column, a third and two thirds of the way up it.
		 */
		Gaps,
	};

	/**
	 * One gap column: a slim upright mast in one of the backdrop's ten gaps, with heads clamped to its front on shelves
	 * and two laser projectors among them, every place facing the audience.
	 */
	struct FGapColumn
	{
		/**
		 * Its index, 0 to 9, from the audience's left (-x).
		 */
		int32 Index = 0;

		/**
		 * Its side: -1 left of the centre line, +1 right.
		 */
		int32 Side = 1;

		/**
		 * Which gap of its side it stands in, `Backdrop::GapOffset`: 0 between
		 * the wall and the innermost wing, 4 inside the outermost wing.
		 */
		int32 Out = 0;

		/**
		 * Its places, heads and projectors together, from the floor up.
		 */
		int32 Places = 0;

		/**
		 * The pivot of its lowest place, metres: the gap's centre line, in the plane of the nearer of its two screens.
		 */
		FVector FirstPlace = FVector::ZeroVector;

		/**
		 * The places its two projectors take, lower first.
		 */
		int32 ProjectorPlaces[Backdrop::ColumnProjectors] = {};

		/**
		 * The pivot of one of its places, metres.
		 */
		FVector PlaceAt(const int32 Place) const
		{
			return FirstPlace + FVector(0.0, Backdrop::HeadPitch * Place, 0.0);
		}
	};

	/**
	 * One laser projector, its housing turned on its mount to where
	 * its looks lie, so the scanners reach every one of them.
	 */
	struct FLaserProjector
	{
		/**
		 * Its index in `RigLayout::LaserProjectors()`: the low pair, the wing pair and the upper pair, each left before
		 * right, then the gap columns' from the audience's left, lower before upper.
		 */
		int32 Index = 0;

		/**
		 * Its bank.
		 */
		ELaserBank Bank = ELaserBank::Low;

		/**
		 * Its side: -1 left of the centre line, +1 right; the fans of the two sides mirror each other.
		 */
		int32 Side = 1;

		/**
		 * The gap column it stands in (`FGapColumn::Index`), for a projector of the gaps' bank.
		 */
		TOptional<int32> Gap;

		/**
		 * The centre of its housing, which the mount turns it about, metres.
		 */
		FVector Housing = FVector::ZeroVector;

		/**
		 * How it is mounted: standing on its base, or upside down under a truss. Its scan field is the same way up in
		 * both, as a hung projector's settings turn its picture.
		 */
		EMounting Mounting = EMounting::Upright;

		/**
		 * The mount's turn in the stage plan: it takes the plan's axes to the projector's, +z its axis (the middle of
		 * its scan field), +x its field's right and +y its field's up.
		 */
		FQuat Mount = FQuat::Identity;

		/**
		 * Where its beams leave, metres.
		 */
		FVector Aperture() const;
	};

	namespace RigLayout
	{
		/**
		 * How far under its truss's centre a hung head's pivot sits, metres.
		 */
		inline constexpr double HangDrop = 0.83;

		/**
		 * The ladders' x, metres either side of the centre line.
		 */
		inline constexpr double LadderX = 22.96;

		/**
		 * The ladder heads' z, metres.
		 */
		inline constexpr double LadderZ = 1.0;

		/**
		 * The pyro units' distances from the centre line, metres, one
		 * either side: the apron leaves out every head within .8 m of one.
		 */
		inline constexpr double FlameUnitOffsets[] = {6.0, 13.2, 15.6, 20.4, 25.2};

		/**
		 * How far in front of its housing's centre (toward the audience) a laser projector's aperture sits, metres.
		 */
		inline constexpr double LaserApertureDepth = 0.218;

		/**
		 * Every moving head, group by group in `EFixtureGroup` order, along each row from -x to +x (a ladder from the
		 * floor up, the audience's left one first), `FixtureCount` in all.
		 */
		PERIHELION_API TConstArrayView<FRigFixture> Fixtures();

		/**
		 * Every rail, `RailCount` in all.
		 */
		PERIHELION_API TConstArrayView<FRail> Rails();

		/**
		 * Every flown batten, bank by bank, offset by offset, side -1 before side +1, `FlownBattenCount` in all.
		 */
		PERIHELION_API TConstArrayView<FFlownBatten> FlownBattens();

		/**
		 * Every laser projector, `LaserProjectorCount` in all.
		 */
		PERIHELION_API TConstArrayView<FLaserProjector> LaserProjectors();

		/**
		 * Every gap column, from the audience's left, `Backdrop::GapCount` in all.
		 */
		PERIHELION_API TConstArrayView<FGapColumn> GapColumns();

		/**
		 * The flown bank of a group, 0 to 3, or none for a group on the stage.
		 */
		PERIHELION_API TOptional<int32> FlownBank(EFixtureGroup Group);

		/**
		 * Every carrier that moves, the rails first and then the flown battens, `MovingCarrierCount` in all.
		 */
		PERIHELION_API TConstArrayView<FCarrier> MovingCarriers();

		/**
		 * A carrier's entry in two lists that hold one for each rail and one
		 * for each flown batten; null for a fixed carrier, which has none.
		 */
		template <typename RailList, typename FlownList> auto EntryFor(const FCarrier& Carrier, RailList& Rails, FlownList& Flown) -> decltype(&Rails[0])
		{
			switch (Carrier.Kind)
			{
				case ECarrierKind::Fixed:
					return nullptr;
				case ECarrierKind::Rail:
					return &Rails[Carrier.Index];
				case ECarrierKind::FlownBatten:
					return &Flown[Carrier.Index];
			}

			checkNoEntry();
			return nullptr;
		}

		/**
		 * A carrier's state at rest: a rail or flown batten level at its height in the plot
		 * (`FRail::Position`, `FFlownBatten::Position`), a fixed one level at the plan's floor.
		 */
		PERIHELION_API FTrussState RestState(const FCarrier& Carrier);

		/**
		 * How a carrier hangs in a frame: a fixed one at its rest in every frame.
		 */
		PERIHELION_API FTrussState CarrierState(const FShowFrame& Frame, const FCarrier& Carrier);

		/**
		 * A carrier's frame in the stage plan for a state: a rail or flown batten at its rest across the stage and
		 * along the hall, raised to the state's height and tilted by its tilt about z; the plan itself for a fixed one.
		 */
		PERIHELION_API FTransform CarrierTransform(const FCarrier& Carrier, const FTrussState& State);

		/**
		 * A carrier's frame in the stage plan as it hangs in a
		 * frame of the show, which takes a place on it to the plan.
		 */
		PERIHELION_API FTransform CarrierTransform(const FShowFrame& Frame, const FCarrier& Carrier);

		/**
		 * Where a head hangs in the stage plan while its carrier is in a state, metres.
		 */
		PERIHELION_API FVector PlanPositionOf(const FRigFixture& Fixture, const FTrussState& Carrier);
	}
}

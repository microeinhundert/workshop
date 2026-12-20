#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"

/**
 * The props' design sheet: where the stage's hardware stands (the fixtures' mounts, the front of the stage, the booth set, the effect devices and the solo set) and the measurements that shape
 * it, in the stage plan's frame (metres; x across the stage toward stage right of the audience, y up, z toward the audience) with angles in degrees. The measurements are read from the design
 * reference (`reference/Perihelion.html` and its frames). A placement is a transform in that frame, which `StageSpace::Transform` carries into Unreal; the props' part places the meshes by
 * them and the Generator's props step shapes the meshes by them, so both read one sheet. What the editor module reads carries `PERIHELION_API`.
 */
namespace Perihelion::PropsLayout
{
	/** The top of the stage deck, metres above the hall floor. */
	inline constexpr double DeckHeight = 1.47;

	/** The fixtures' slots along the apron: every 1.2 m from -38.4 to 38.4 m, less the slots within .8 m of a pyro jet. */
	inline constexpr double ApronPitch = 1.2;

	/** How far a standing fixture's pivot (where its pan and tilt axes meet) stands above its base pad's centre. */
	inline constexpr double PadDrop = 0.561;

	/** How far a hung fixture's pivot hangs below its truss's axis. */
	inline constexpr double HangDrop = 0.83;

	/** The x of the side ladders' masts, metres either side of the centre line. */
	inline constexpr double LadderX = 22.96;

	/** Where the solo view's set stands: 300 m upstage of the stage, behind the LED wall, at the stage's height, where nothing of the hall reaches into its view. */
	inline const FVector SoloSetOrigin(0.0, 0.0, -300.0);

	/** How a fixture is mounted. */
	enum class EFixtureMount : uint8
	{
		/** Upright on a steel base pad on the deck or a riser. */
		Pad,

		/** Upside down on a clamp from a truss's bottom chords. */
		Clamp,

		/** Upside down under a ladder's cantilever shelf. */
		Shelf,
	};

	/** One fixture's place: what it hangs from, its pivot in that parent's frame at rest and how it is mounted. */
	struct FFixturePlace
	{
		/** Its group, 0 to 8, as `FixtureGroupSizes` counts them. */
		int32 Group = 0;

		/** What it hangs from. */
		EFixtureParent Parent = EFixtureParent::Stage;

		/** Which rail or flown batten; 0 on the stage. */
		int32 ParentIndex = 0;

		/** Its pivot in its parent's frame, metres. */
		FVector Position = FVector::ZeroVector;

		/** How it is mounted; a fixture mounted by a clamp or a shelf hangs upside down. */
		EFixtureMount Mount = EFixtureMount::Pad;
	};

	/** One tier of the rear risers, standing on the deck. */
	struct FRiserTier
	{
		/** The depth of the tier's centre, metres. */
		double Z = 0.0;

		/** Its width across the stage, metres. */
		double Width = 0.0;

		/** Its height above the deck, metres. */
		double Height = 0.0;
	};

	/** A near-field monitor stack beside the booth: its frame, turned to face the performer, and the rack in it that tilts its three cabinets toward the performer's head. */
	struct FMonitorStack
	{
		/** The stack's foot, metres. */
		FVector Position = FVector::ZeroVector;

		/** Its turn about the vertical, degrees, so the cabinets' grilles (their -z) face the performer. */
		double Yaw = 0.0;

		/** The rack's pivot in the stack's frame, metres. */
		FVector RackPosition = FVector::ZeroVector;

		/** The rack's tilt about the stack's x, degrees. */
		double RackTilt = 0.0;
	};

	/** The x of the pyro jets, metres either side of the centre line. */
	PERIHELION_API TConstArrayView<double> PyroX();

	/** The apron's slots, as multiples of `ApronPitch` from the centre line: -32 to 32, less those within .8 m of a pyro jet. */
	PERIHELION_API TArray<int32> ApronSlots();

	/** Every fixture's place, group by group (apron, high rear row, rails, ladders, back row, the four banks of flown battens), each row from stage left. */
	PERIHELION_API TArray<FFixturePlace> FixturePlaces();

	/** A rail's centre at rest, rails 0 to 6 from stage left. */
	PERIHELION_API FVector RailPosition(int32 Rail);

	/** A flown batten's centre at rest, in `RigLayout::FlownBattens` order: bank by bank, offset by offset, stage left first. */
	PERIHELION_API FVector FlownBattenPosition(int32 Batten);

	/** The centres of the base pads under the fixtures that stand on pads. */
	PERIHELION_API TArray<FVector> BasePads();

	/** The ladders' cantilever shelves (one over each ladder fixture), centres. */
	PERIHELION_API TArray<FVector> LadderShelves();

	/** The 40 pit units along the stage's front, their feet's centres. */
	PERIHELION_API TArray<FVector> PitUnits();

	/** The 54 barricade sections in front of the pit, their feet's centres. */
	PERIHELION_API TArray<FVector> Barricades();

	/** The six CO2 nozzles on the apron's front edge, their feet's centres, stage left first. */
	PERIHELION_API TArray<FVector> Co2Nozzles();

	/** The ten pyro jets on the apron, their centres, stage left first. */
	PERIHELION_API TArray<FVector> PyroJets();

	/** The six laser projectors, bank by bank, stage left before stage right, their housings' centres. */
	PERIHELION_API TArray<FVector> LaserProjectors();

	/** The steel base under a laser projector, its centre: .355 m below the housing's. */
	PERIHELION_API FVector LaserBase(const FVector& Projector);

	/** The three rear riser tiers, front to back. */
	PERIHELION_API TArray<FRiserTier> RiserTiers();

	/** Where the stair of side -1 (stage left) or +1 stands, from the deck up to the booth's platform: its frame's origin, on the hall floor under the stair's centre line, which its heights are measured from. */
	PERIHELION_API FVector Stair(int32 Side);

	/** The four players on the booth's desk, from stage left; the outer two wear red side rails. */
	PERIHELION_API TArray<FTransform> BoothPlayers();

	/** Whether a player of `BoothPlayers` is one of the outer pair. */
	PERIHELION_API bool IsOuterPlayer(int32 Player);

	/** The console between the players, its foot's centre. */
	PERIHELION_API FVector Console();

	/** One near-field monitor stack, side -1 (stage left) or +1. */
	PERIHELION_API FMonitorStack MonitorStack(int32 Side);

	/** The six near-field cabinets, three per stack from the bottom, stage left first. */
	PERIHELION_API TArray<FTransform> MonitorCabinets();

	/** The booth's box (the platform under the desk), centre and size. */
	PERIHELION_API FBox BoothBox();

	/** The desk's top, centre and size. */
	PERIHELION_API FBox Desk();

	/** The truss meshes of B1's lattice the props stand: the ladders' masts and the front laser stands, each with its length, metres, and its placement. */
	struct FTrussPlacement
	{
		/** The truss's length, metres, which names its mesh (`StageAssets::TrussMesh`). */
		double Length = 0.0;

		/** Its placement: the truss mesh runs along its x, centred on its origin. */
		FTransform Placement;
	};

	/** The ladders' masts and the front laser stands. */
	PERIHELION_API TArray<FTrussPlacement> MountTrusses();

	/** The solo set's bar truss and its two posts, in the solo set's frame. */
	PERIHELION_API TArray<FTrussPlacement> SoloTrusses();

	/** The solo set's bar, in the solo set's frame: 11.25 m up and 4 m toward the camera, turned 15.47 degrees about the vertical. */
	PERIHELION_API FTransform SoloBar();

	/** The solo set's hero fixture, in the solo set's frame: hung upside down from the bar's clamp. */
	PERIHELION_API FTransform SoloFixture();
}

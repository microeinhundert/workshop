#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "SmokeMachines.h"
#include "VenueLayout.h"

/**
 * The props' design sheet: where the stage's hardware stands (the fixtures' mounts, the front of the stage, the booth
 * set and the effect devices) and the measurements that shape it, in the stage plan's frame (metres; x across the stage
 * toward house right, y up, z toward the audience) with angles in degrees. A placement is a transform in that frame,
 * which `StageSpace::Transform` carries into Unreal; the props' part places the meshes by them and the Generator's
 * props step shapes the meshes by them, so both read one sheet. What the editor module reads carries `PERIHELION_API`.
 */
namespace Perihelion::PropsLayout
{
	/**
	 * The fixtures' slots along the apron: every 1.2 m from -38.4 to 38.4 m, less the slots within .8 m of a pyro jet.
	 */
	inline constexpr double ApronPitch = 1.2;

	/**
	 * How far a moving head's feet (its base's rubber skids) stand below its pivot, where its pan and tilt axes meet.
	 */
	inline constexpr double FixtureFootDepth = 0.5555;

	/**
	 * How thick the steel pad under a standing fixture is: a 25 mm floor plate.
	 */
	inline constexpr double BasePadThickness = 0.025;

	/**
	 * How far a standing fixture's pivot stands above its base pad's centre: its feet on the pad's top.
	 */
	inline constexpr double PadDrop = FixtureFootDepth + BasePadThickness / 2.0;

	/**
	 * How tall a pyro jet's body is (the props step's `PyroJet` model), which stands on the deck.
	 */
	inline constexpr double PyroJetHeight = 0.32;

	/**
	 * How a fixture of the lighting plot is mounted.
	 */
	enum class EFixtureMount : uint8
	{
		/**
		 * Upright on a steel base pad on the deck or a riser.
		 */
		Pad,

		/**
		 * Upside down on a clamp from a truss's bottom chords.
		 */
		Clamp,

		/**
		 * Upside down under a cantilever shelf from a ladder's or a gap column's mast.
		 */
		Shelf,
	};

	/**
	 * How a fixture of the lighting plot is mounted: a standing one on a pad, a
	 * ladder's or a gap column's under its shelf, every other hung one on a clamp.
	 */
	PERIHELION_API EFixtureMount MountOf(const FRigFixture& Fixture);

	/**
	 * One tier of the rear risers, standing on the deck.
	 */
	struct FRiserTier
	{
		/**
		 * The depth of the tier's centre, metres.
		 */
		double Z = 0.0;

		/**
		 * Its width across the stage, metres.
		 */
		double Width = 0.0;

		/**
		 * Its height above the deck, metres.
		 */
		double Height = 0.0;
	};

	/**
	 * A near-field monitor stack beside the booth: its frame, turned to face the performer, and the rack in it that
	 * tilts its three cabinets until the middle one's axis meets the performer's ears.
	 */
	struct FMonitorStack
	{
		/**
		 * The stack's foot, metres.
		 */
		FVector Position = FVector::ZeroVector;

		/**
		 * Its turn about the vertical, degrees, so the cabinets' grilles (their -z) face the performer.
		 */
		double Yaw = 0.0;

		/**
		 * The rack's pivot in the stack's frame, metres.
		 */
		FVector RackPosition = FVector::ZeroVector;

		/**
		 * The rack's tilt about the stack's x, degrees.
		 */
		double RackTilt = 0.0;
	};

	/**
	 * The apron's slots, as multiples of `ApronPitch` from the centre line: the
	 * apron heads' cells (-32 to 32, less those within .8 m of a pyro jet).
	 */
	PERIHELION_API TArray<int32> ApronSlots();

	/**
	 * The centres of the base pads under the fixtures that stand on pads.
	 */
	PERIHELION_API TArray<FVector> BasePads();

	/**
	 * How far behind a ladder head's pivot its mast's centre stands, metres.
	 */
	inline constexpr double LadderMastSetBack = 0.82;

	/**
	 * The side ladders' masts' centre along the stage (z): 16 m standard trusses standing on
	 * the deck at `RigLayout::LadderX`, `LadderMastSetBack` behind the ladder heads' pivots.
	 */
	inline constexpr double LadderMastZ = RigLayout::LadderZ - LadderMastSetBack;

	/**
	 * How far behind a gap column's places its mast's centre stands: the head's
	 * pan sweep and half the mast's depth, so the mast hides behind its heads.
	 */
	PERIHELION_API double ColumnMastSetBack();

	/**
	 * A cantilever shelf over a hung head, from its mast's centre line to 30 cm in front of the head's pivot.
	 */
	struct FHeadShelf
	{
		/**
		 * Its centre, metres.
		 */
		FVector Centre = FVector::ZeroVector;

		/**
		 * Its depth, from the mast's centre line to its front, metres.
		 */
		double Depth = 0.0;

		/**
		 * The z of the mast's front face, where the shelf's two braces end.
		 */
		double MastFace = 0.0;
	};

	/**
	 * The cantilever shelves over the ladders' and the gap columns' heads, one each, in `RigLayout::Fixtures()` order.
	 */
	PERIHELION_API TArray<FHeadShelf> HeadShelves();

	/**
	 * The 40 pit units along the stage's front, their feet's centres.
	 */
	PERIHELION_API TArray<FVector> PitUnits();

	/**
	 * The 54 barricade sections in front of the pit, their feet's centres.
	 */
	PERIHELION_API TArray<FVector> Barricades();

	/**
	 * The CO2 nozzles' places along each half of the apron, in slots from the centre
	 * line: midway between two, so that the head on either side turns clear of the jet.
	 */
	inline constexpr double Co2NozzleSlots[] = {3.5, 7.5, 13.5};

	/**
	 * The six CO2 nozzles on the apron's front edge, their feet's centres, house left first.
	 */
	PERIHELION_API TArray<FVector> Co2Nozzles();

	/**
	 * Where each nozzle's gas leaves it, in the nozzles' order.
	 */
	PERIHELION_API TArray<FVector> Co2Outlets();

	/**
	 * The ten pyro jets on the apron (the plot's flame units,
	 * `RigLayout::FlameUnitOffsets`), their centres, house left first.
	 */
	PERIHELION_API TArray<FVector> PyroJets();

	/**
	 * The places along each half of the apron of the smoke machines that throw columns, in slots from the centre line:
	 * midway between two heads, clear of the jets and the flames, and the inner pair where its column frames the LED
	 * wall for the audience in the middle and covers none of it.
	 */
	inline constexpr double SmokeColumnSlots[] = {6.5, 15.5, 24.5};

	/**
	 * How wide, tall and deep a smoke machine of a class stands, metres, its front along the depth.
	 */
	PERIHELION_API FVector SmokeMachineSize(SmokeMachines::EKind Kind);

	/**
	 * The stage's smoke machines, in the order of `FEffectDevicesState::SmokeMachines`:
	 * the vertical foggers on the apron, then the four fan-driven generators either
	 * side of the booth and of the risers and the two fog machines in the wings.
	 */
	PERIHELION_API TConstArrayView<SmokeMachines::FMachine> SmokeMachines();

	/**
	 * The name of the stage's piece that draws the laser projectors'
	 * housings, one instance each in the order of `LaserProjectors`.
	 */
	inline constexpr const TCHAR* LaserProjectorsPiece = TEXT("LaserProjectors");

	/**
	 * The laser projectors' housings, in `RigLayout::LaserProjectors` order,
	 * each turned on its mount about its centre, a hung one upside down.
	 */
	PERIHELION_API TArray<FTransform> LaserProjectors();

	/**
	 * The steel base a laser projector is bolted to, its centre: .38 m below the housing's,
	 * clear of a housing tilted on its mount, and as far above that of a hung one.
	 */
	PERIHELION_API FVector LaserBase(const FLaserProjector& Projector);

	/**
	 * The three rear riser tiers, front to back.
	 */
	PERIHELION_API TArray<FRiserTier> RiserTiers();

	/**
	 * Where the stair of side -1 (house left) or +1 (house right) stands, from the deck up to the booth's platform:
	 * its frame's origin, on the hall floor under the stair's centre line, which its heights are measured from.
	 */
	PERIHELION_API FVector Stair(int32 Side);

	/**
	 * How deep a tread of a booth stair is, metres: its front edge lies half of it in front of its middle.
	 */
	inline constexpr double StairTreadDepth = 0.336;

	/**
	 * The treads of a booth stair from the lowest up: the middle of each one's top, in the stair's frame.
	 */
	PERIHELION_API TArray<FVector> StairTreads();

	/**
	 * How high the top of a stair's handrail lies over the front edge of every tread and over the landing, metres.
	 */
	inline constexpr double StairRailHeight = 1.0;

	/**
	 * Half the thickness of a stair's handrail, metres: a scaffold tube, 48.3 mm across.
	 */
	inline constexpr double StairRailRadius = 0.0483 / 2.0;

	/**
	 * The radius a stair's rails turn their bends on, to the tube's axis, metres.
	 */
	inline constexpr double StairRailBend = 0.145;

	/**
	 * Half the thickness of the posts between a handrail's legs,
	 * metres: a tube 42.4 mm across, which ends within the rail.
	 */
	inline constexpr double StairPostRadius = 0.0424 / 2.0;

	/**
	 * Half the thickness of a stair's knee rail, metres: a tube 33.7 mm across.
	 */
	inline constexpr double StairKneeRailRadius = 0.0337 / 2.0;

	/**
	 * How far apart the feet of two neighbouring supports of a stair's handrail stand at most, metres.
	 */
	inline constexpr double StairPostSpacing = 1.2;

	/**
	 * A post of a stair's handrail.
	 */
	struct FStairPost
	{
		/**
		 * Where it stands, metres.
		 */
		FVector Foot = FVector::ZeroVector;

		/**
		 * Where it ends, on the rail's axis, metres.
		 */
		FVector Top = FVector::ZeroVector;
	};

	/**
	 * The handrail on one side of a booth stair, in the stair's frame: tubes given
	 * by their axes, a bent one by the corners where its straight runs would meet.
	 */
	struct FStairHandrail
	{
		/**
		 * The rail: one tube from its foot on the lowest tread, up along the flight and
		 * level over the landing, to its foot on the landing. The outer side's turns the
		 * landing's back corner and guards its back edge as far as the booth's riser.
		 */
		TArray<FVector> Rail;

		/**
		 * The knee rail under it, from the rail's first leg to its last.
		 */
		TArray<FVector> KneeRail;

		/**
		 * The posts between the rail's two legs, from the lowest up.
		 */
		TArray<FStairPost> Posts;
	};

	/**
	 * The handrail on the inner side (beside the booth) or the outer side of the stair
	 * of side -1 (house left) or +1 (house right), placed from the treads it runs over.
	 */
	PERIHELION_API FStairHandrail StairHandrail(int32 Side, bool bIsInner);

	/**
	 * The four players on the booth's desk, from house left; the outer two wear red side rails.
	 */
	PERIHELION_API TArray<FTransform> BoothPlayers();

	/**
	 * Whether a player of `BoothPlayers` is one of the outer pair.
	 */
	PERIHELION_API bool IsOuterPlayer(int32 Player);

	/**
	 * The console between the players, its foot's centre.
	 */
	PERIHELION_API FVector Console();

	/**
	 * How high the rail along the top of a section of barrier lies, its middle, metres.
	 */
	inline constexpr double BarricadeRailHeight = 1.127;

	/**
	 * Half that rail's thickness, metres.
	 */
	inline constexpr double BarricadeRailRadius = 0.028;

	/**
	 * The point between the performer's ears as they play: bent over the decks, where their skeleton has it on average
	 * through the groove. What lights them, pins them or sounds to them aims here.
	 */
	PERIHELION_API FVector PerformerHead();

	/**
	 * One near-field monitor stack, side -1 (house left) or +1 (house right).
	 */
	PERIHELION_API FMonitorStack MonitorStack(int32 Side);

	/**
	 * The six near-field cabinets, three per stack from the bottom, house left first.
	 */
	PERIHELION_API TArray<FTransform> MonitorCabinets();

	/**
	 * The booth's riser behind the block, from the deck up to
	 * where the performer stands (`VenueLayout::BoothRiserTop`).
	 */
	PERIHELION_API FBox BoothBox();

	/**
	 * The desk's top, centre and size.
	 */
	PERIHELION_API FBox Desk();

	/**
	 * A truss of the venue's kinds the props stand: its kind, which
	 * names its mesh (`StageAssets::TrussMesh`), and its placement.
	 */
	struct FTrussPlacement
	{
		/**
		 * The truss's kind, one of `VenueLayout::TrussTypes`.
		 */
		VenueLayout::FTrussType Type;

		/**
		 * Its placement: the truss mesh runs along its x, centred on its origin.
		 */
		FTransform Placement;
	};

	/**
	 * The ladders' masts, the front laser stands and the gap columns'
	 * masts, each column's from the deck to the top of its highest shelf.
	 */
	PERIHELION_API TArray<FTrussPlacement> MountTrusses();
}

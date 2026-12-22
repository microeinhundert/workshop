#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The venue's design sheet: where the hall's large rigid structure stands and how large it is, in the stage plan's
 * frame (metres; x across the stage toward house right, y up, z toward the audience; angles in degrees), as the design
 * sheet has it (`projects/perihelion/docs/rebuild-plan.md`). The Generator builds the meshes from it and the venue part
 * places them by it, so the two cannot disagree; everything crosses into Unreal's world through `StageSpace`. The rails
 * and flown battens stand where the lighting plot (`RigLayout`) puts them.
 */
namespace Perihelion::VenueLayout
{
	/**
	 * The front edge of the stage's apron.
	 */
	inline constexpr double ApronEdge = 5.5;

	/**
	 * The hall's back wall, 67.125 m behind the apron edge.
	 */
	inline constexpr double BackWall = 72.625;

	/**
	 * The hall's upstage end, 20 m behind the stage's centre line.
	 */
	inline constexpr double UpstageEnd = -20.0;

	/**
	 * Where the floor, the ceiling, the side walls and the roof's girders end: a metre behind the back wall's face, so
	 * no seam shows at the corner.
	 */
	inline constexpr double HallEnd = BackWall + 1.0;

	/**
	 * The length of the floor, the ceiling, the side walls and the girders.
	 */
	inline constexpr double HallLength = HallEnd - UpstageEnd;

	/**
	 * The depth of the hall's middle, where the floor, the ceiling, the side walls and the girders are centred.
	 */
	inline constexpr double HallMiddle = (UpstageEnd + HallEnd) / 2.0;

	/**
	 * The back wall's width, from one side wall to the other.
	 */
	inline constexpr double BackWallWidth = 66.0;

	/**
	 * The back wall's thickness, behind its face at `BackWall`.
	 */
	inline constexpr double BackWallThickness = 0.56;

	/**
	 * The side walls' distance from the centre line.
	 */
	inline constexpr double SideWall = 33.0;

	/**
	 * The ceiling's height.
	 */
	inline constexpr double CeilingHeight = 24.0;

	/**
	 * The floor's width: it runs on past the side walls.
	 */
	inline constexpr double FloorWidth = 94.0;

	/**
	 * The floor's thickness, below its top at 0.
	 */
	inline constexpr double FloorThickness = 0.24;

	/**
	 * Where the rake of the rear stalls starts, its foot level with the floor.
	 */
	inline constexpr double RakeStart = 49.0;

	/**
	 * How far the rake rises toward the back wall, metres a metre.
	 */
	inline constexpr double RakeSlope = 0.076;

	/**
	 * The rake's width.
	 */
	inline constexpr double RakeWidth = 64.0;

	/**
	 * The rake's thickness.
	 */
	inline constexpr double RakeThickness = 0.28;

	/**
	 * The balconies' levels, each a band 1.3 m tall round the hall, lit by a strip along its lip.
	 */
	inline constexpr int32 BalconyCount = 3;

	/**
	 * The height of the lowest balcony.
	 */
	inline constexpr double FirstBalconyHeight = 4.0;

	/**
	 * The height from one balcony to the next.
	 */
	inline constexpr double BalconySpacing = 4.0;

	/**
	 * How far the back wall's balconies run across, into the side walls' balconies.
	 */
	inline constexpr double BackBalconyWidth = 88.0;

	/**
	 * Where the side walls' balconies start; they run from there to the back wall.
	 */
	inline constexpr double SideBalconyStart = 5.0;

	/**
	 * The stage platform's width.
	 */
	inline constexpr double PlatformWidth = 83.0;

	/**
	 * The stage platform's depth, upstage to downstage.
	 */
	inline constexpr double PlatformDepth = 23.0;

	/**
	 * The height of the deck's top above the hall's floor: what stands on the stage stands on it.
	 */
	inline constexpr double DeckTop = 1.47;

	/**
	 * The depth of the platform's centre, 6 m upstage.
	 */
	inline constexpr double PlatformCentreZ = -6.0;

	/**
	 * The length of the deck's panels, stage platforms laid long side across the stage in rows from the downstage edge,
	 * the two outermost of each row cut to 1.5 m so the joints run symmetric about the centre line.
	 */
	inline constexpr double DeckPanelLength = 2.0;

	/**
	 * The width of a deck panel, which is the depth of a row.
	 */
	inline constexpr double DeckPanelWidth = 1.0;

	/**
	 * The thickness of a deck panel.
	 */
	inline constexpr double DeckPanelThickness = 0.1;

	/**
	 * How far the rubber nosing along the deck's downstage lip, an angle over the edge, reaches onto the deck.
	 */
	inline constexpr double NosingTop = 0.03;

	/**
	 * How far the nosing reaches down the deck's face.
	 */
	inline constexpr double NosingFace = 0.05;

	/**
	 * The thickness of the nosing's rubber.
	 */
	inline constexpr double NosingThickness = 0.004;

	/**
	 * How much wider a display frame is than the face it holds, both sides together.
	 */
	inline constexpr double DisplayFrameMarginAcross = 0.076;

	/**
	 * How much taller a display frame is than the face it holds, half of it below the face's foot.
	 */
	inline constexpr double DisplayFrameMarginUp = 0.085;

	/**
	 * The height of the LED wall's centre and every wing's: the wall's display frame stands on the deck, so the wall,
	 * the tallest of them, keeps its frame out of the deck, and every wing shares the wall's centre line.
	 */
	inline constexpr double ScreenCentreHeight = DeckTop + (Backdrop::WallHeight + DisplayFrameMarginUp) / 2.0;

	/**
	 * The width of the booth's LED front panel in tiles.
	 */
	inline constexpr int32 BoothScreenTilesAcross = 18;

	/**
	 * The height of the booth's LED front panel in tiles.
	 */
	inline constexpr int32 BoothScreenTilesHigh = 4;

	/**
	 * The booth's panel's width, 9 m.
	 */
	inline constexpr double BoothScreenWidth = BoothScreenTilesAcross * Backdrop::TileSize;

	/**
	 * The booth's panel's height, 2 m.
	 */
	inline constexpr double BoothScreenHeight = BoothScreenTilesHigh * Backdrop::TileSize;

	/**
	 * The booth's desk, the top of its block: the panel's display frame stands on the deck and the panel's top is flush
	 * with the desk.
	 */
	inline constexpr double BoothDeskTop = DeckTop + DisplayFrameMarginUp / 2.0 + BoothScreenHeight;

	/**
	 * The top of the booth's riser behind the block, where the performer stands: the desk is 95.3 cm above it, a
	 * standing worktop's height.
	 */
	inline constexpr double BoothRiserTop = BoothDeskTop - 0.953;

	/**
	 * The centre of the DJ booth's block, which stands on the deck up to the desk and whose front face is the booth's
	 * LED panel (`BoothScreen`).
	 */
	inline const FVector BoothBlockCentre(0.0, (DeckTop + BoothDeskTop) / 2.0, -2.365);

	/**
	 * The booth's block's width, height and depth.
	 */
	inline const FVector BoothBlockSize(BoothScreenWidth, BoothDeskTop - DeckTop, 1.33);

	/**
	 * The radius the booth's block's edges are rounded by.
	 */
	inline constexpr double BoothBlockEdgeRadius = 0.047;

	/**
	 * The section of a box truss.
	 */
	enum class ETrussSection : uint8
	{
		/**
		 * The stage's box truss, 52 by 56 cm between chord centres, its chords 72 mm across.
		 */
		Standard,

		/**
		 * The slimmer truss of the wings' towers, 37.4 by 38.1 cm.
		 */
		Tower,

		/**
		 * The slimmer truss of the laser stands, 40.6 by 42.6 cm.
		 */
		Stand,
	};

	/**
	 * A truss section's measurements.
	 */
	struct FTrussSection
	{
		/**
		 * The distance between the chords' centres across the truss's height (its local y).
		 */
		double Height = 0.0;

		/**
		 * The distance between the chords' centres across its depth (its local z).
		 */
		double Depth = 0.0;

		/**
		 * The radius of the four chords along the truss's length.
		 */
		double ChordRadius = 0.0;

		/**
		 * The radius of the diagonals that zigzag along the truss's two sides, one a bay.
		 */
		double DiagonalRadius = 0.0;

		/**
		 * The radius of the diagonals across its top and bottom, one on every second bay.
		 */
		double CrossRadius = 0.0;

		/**
		 * The radius of the verticals in its sides, and of the end frames' bars across.
		 */
		double VerticalRadius = 0.0;
	};

	/**
	 * The measurements of a section.
	 */
	PERIHELION_API FTrussSection TrussSection(ETrussSection Section);

	/**
	 * The length of the conical couplers at a truss's chord ends, sleeves held to the next truss's by a spigot pin
	 * across each.
	 */
	inline constexpr double TrussCouplerLength = 0.08;

	/**
	 * How much wider a coupler is than its chord: its radius over the chord's.
	 */
	inline constexpr double TrussCouplerWidening = 1.3;

	/**
	 * The radius of a coupler's spigot pin, whose head is on one end and whose R-clip goes through the other.
	 */
	inline constexpr double TrussPinRadius = 0.006;

	/**
	 * How far the spigot pin stands out of the coupler on each side.
	 */
	inline constexpr double TrussPinStandOut = 0.012;

	/**
	 * A kind of truss, which is one mesh.
	 */
	struct FTrussType
	{
		/**
		 * Its length, metres.
		 */
		double Length = 0.0;

		/**
		 * Its section.
		 */
		ETrussSection Section = ETrussSection::Standard;

		/**
		 * Whether two trusses are of one kind, so they share a mesh.
		 */
		bool operator==(const FTrussType& Other) const = default;
	};

	/**
	 * One truss in the venue.
	 */
	struct FTruss
	{
		/**
		 * Its kind.
		 */
		FTrussType Type;

		/**
		 * Its centre in its carrier's frame (`RigLayout::CarrierTransform`): in the hall's for a fixed truss, the
		 * carrier's own centre for a rail's or flown batten's.
		 */
		FVector Centre = FVector::ZeroVector;

		/**
		 * Its roll about z, degrees: 0 lays it across the stage, 90 stands it upright.
		 */
		double RollDegrees = 0.0;

		/**
		 * What carries it: the hall (`ECarrier::Fixed`), a rail or a flown batten.
		 */
		ECarrier Carrier = ECarrier::Fixed;

		/**
		 * Which rail or flown batten; 0 in the hall.
		 */
		int32 CarrierIndex = 0;
	};

	/**
	 * A hang bar across the stage: a truss hung from seven hoists under the roof, its drops 1.5 m in from its ends.
	 */
	struct FHangBar
	{
		/**
		 * The height of its axis, metres.
		 */
		double Height = 0.0;

		/**
		 * The depth it hangs at, metres toward the audience.
		 */
		double Z = 0.0;

		/**
		 * How long it is across the stage, metres.
		 */
		double Length = 0.0;
	};

	/**
	 * A hoist: a cable from a pin on a rail or flown batten to its anchor under the roof.
	 */
	struct FHoist
	{
		/**
		 * What it carries: a rail or a flown batten.
		 */
		ECarrier Carrier = ECarrier::Rail;

		/**
		 * Which rail or flown batten.
		 */
		int32 CarrierIndex = 0;

		/**
		 * Where the cable is pinned, in the frame of what it carries, so it moves with it.
		 */
		FVector Pin = FVector::ZeroVector;

		/**
		 * Where the cable ends under the roof, in the hall's frame.
		 */
		FVector Anchor = FVector::ZeroVector;
	};

	/**
	 * A flat face: a screen, a baffle or a glow panel.
	 */
	struct FPanel
	{
		/**
		 * The face's centre.
		 */
		FVector Centre = FVector::ZeroVector;

		/**
		 * How wide it is, metres.
		 */
		double Width = 0.0;

		/**
		 * How high it is, metres.
		 */
		double Height = 0.0;
	};

	/**
	 * One PA cabinet.
	 */
	struct FPaCabinet
	{
		/**
		 * The cabinet's centre.
		 */
		FVector Centre = FVector::ZeroVector;

		/**
		 * How far it is tilted down toward the audience, degrees about x.
		 */
		double TiltDegrees = 0.0;
	};

	/**
	 * A wash over the audience, a canopy beam across the hall.
	 */
	struct FWash
	{
		/**
		 * The canopy beam's height.
		 */
		double Height = 0.0;

		/**
		 * The depth it hangs at.
		 */
		double Z = 0.0;

		/**
		 * The canopy beam's length.
		 */
		double Length = 0.0;
	};

	/**
	 * The hoists: two on every rail and every flown batten.
	 */
	inline constexpr int32 HoistCount = 2 * (RailCount + FlownBattenCount);

	/**
	 * The height of the hoists' anchors under the roof.
	 */
	inline constexpr double AnchorHeight = 22.34;

	/**
	 * The height of the roof's trusses, girders and carrier beams.
	 */
	inline constexpr double RoofHeight = 23.0;

	/**
	 * The trusses across the roof.
	 */
	inline constexpr int32 RoofTrussCount = 11;

	/**
	 * A roof truss's length.
	 */
	inline constexpr double RoofTrussLength = 96.0;

	/**
	 * The depth of the roof truss furthest upstage.
	 */
	inline constexpr double FirstRoofTrussZ = -14.0;

	/**
	 * The distance from one roof truss to the next, toward the audience.
	 */
	inline constexpr double RoofTrussSpacing = 8.0;

	/**
	 * The roof's girders, which run the hall's length.
	 */
	inline constexpr int32 RoofGirderCount = 11;

	/**
	 * The distance from one girder to the next, across the hall.
	 */
	inline constexpr double RoofGirderSpacing = 6.0;

	/**
	 * The depth of the row of crossed braces furthest upstage, a pair between every two girders.
	 */
	inline constexpr double FirstRoofBraceZ = -16.0;

	/**
	 * The distance from one row of braces to the next, toward the audience.
	 */
	inline constexpr double RoofBraceSpacing = 8.0;

	/**
	 * How far a brace rises from one girder to the other.
	 */
	inline constexpr double RoofBraceRise = 1.1;

	/**
	 * A brace's radius.
	 */
	inline constexpr double RoofBraceRadius = 0.085;

	/**
	 * The columns along each side wall.
	 */
	inline constexpr int32 WallColumnCount = 17;

	/**
	 * The depth of the wall column furthest upstage.
	 */
	inline constexpr double FirstWallColumnZ = -14.75;

	/**
	 * The distance from one wall column to the next, toward the audience.
	 */
	inline constexpr double WallColumnSpacing = 5.25;

	/**
	 * How far off the hall's centre line an exit sign's lit face stands, metres: 2 mm proud of its housing's front.
	 */
	inline constexpr double ExitSignFace = 31.853;

	/**
	 * How high the middle of an exit sign's face hangs: the middle of its housing, over the panel between two columns.
	 */
	inline constexpr double ExitSignHeight = 4.35;

	/**
	 * How wide an exit sign's face is along the wall, twice its height as its two square fields ask.
	 */
	inline constexpr double ExitSignWidth = 0.6;

	/**
	 * How tall an exit sign's face is: enough to be read from 60 m, the two hundredth part of its distance that a sign
	 * lit from inside is made for.
	 */
	inline constexpr double ExitSignTall = 0.3;

	/**
	 * The height of the roof spines, six linear LED fixtures along the hall (`Spines`).
	 */
	inline constexpr double SpineHeight = 22.255;

	/**
	 * The depth of the spines' middle.
	 */
	inline constexpr double SpineCentreZ = 49.0;

	/**
	 * A spine's length.
	 */
	inline constexpr double SpineLength = 41.96;

	/**
	 * The LED wall's screen, 26 by 17 m, its centre `ScreenCentreHeight` up at z -16.9.
	 */
	PERIHELION_API FPanel LedWall();

	/**
	 * The ten LED wing screens (`Backdrop.h`), five per side, each a gap and its own width further out, 2.35 m further
	 * downstage and a metre shorter than the one inside it; house left first, inside out.
	 */
	PERIHELION_API TConstArrayView<FPanel> Wings();

	/**
	 * How far behind its wing's face a wing's tower truss stands, metres.
	 */
	inline constexpr double WingTowerSetBack = 0.19;

	/**
	 * The centre of the upright 18 m tower truss a wing hangs on: behind the wing's centre, so the gaps either side
	 * stay clear for the gap columns.
	 */
	PERIHELION_API FVector WingTower(const FPanel& Wing);

	/**
	 * The faces with a display frame behind them in the hall: the LED wall, then the ten wings.
	 */
	PERIHELION_API TConstArrayView<FPanel> FramedScreens();

	/**
	 * A display frame's outline for a face: `DisplayFrameMarginAcross` wider and `DisplayFrameMarginUp` taller than the
	 * face.
	 */
	PERIHELION_API FVector2D DisplayFrameOutline(const FPanel& Face);

	/**
	 * The booth's LED front panel: on the block's front face, 18 by 4 tiles (9 by 2 m), its top flush with the desk,
	 * its frame standing on the deck.
	 */
	PERIHELION_API FPanel BoothScreen();

	/**
	 * The width of a rail's or a flown batten's LED screen in tiles, 9 m.
	 */
	inline constexpr int32 CarrierScreenTilesAcross = 18;

	/**
	 * The height of a rail's or a flown batten's LED screen in tiles, 1 m.
	 */
	inline constexpr int32 CarrierScreenTilesHigh = 2;

	/**
	 * The height of a rail screen's bottom edge over its truss's axis: just over the truss's top chords.
	 */
	inline constexpr double RailScreenBottom = 0.32;

	/**
	 * A rail's LED screen in front of its truss, in the rail's frame: its bottom `RailScreenBottom` over the truss's
	 * axis, 30 cm in front of it.
	 */
	PERIHELION_API FPanel RailScreen();

	/**
	 * A flown batten's screen facing the audience, in the batten's frame, its centre 15 cm over the batten's axis and
	 * 56 cm in front of it; the other faces the stage at the mirrored depth.
	 */
	PERIHELION_API FPanel BattenScreen();

	/**
	 * The hang bars: two over the stage, then the three that carry the wing baffles.
	 */
	PERIHELION_API TConstArrayView<FHangBar> HangBars();

	/**
	 * Every truss of the structure: 60 (the side ladders' masts and the laser stands are the props').
	 */
	PERIHELION_API TConstArrayView<FTruss> Trusses();

	/**
	 * Every kind of truss the venue and its props use, each built once: the structure's and the props' (ladder masts,
	 * laser stands, the solo set's bar and posts).
	 */
	PERIHELION_API TConstArrayView<FTrussType> TrussTypes();

	/**
	 * The `HoistCount` hoists: each rail's and flown batten's two pins, 4 m either side of its centre, rails first.
	 */
	PERIHELION_API TConstArrayView<FHoist> Hoists();

	/**
	 * The x of the PA's four arrays: house left at -13.35 and -28.5 m, then house right at 13.35 and 28.5 m.
	 */
	PERIHELION_API TConstArrayView<double> PaArrays();

	/**
	 * The 60 PA cabinets, array by array, top to bottom: 15 per array from y 17 at z 3, each 60.3 cm below the last
	 * along its tilt, tilting down to 38.4 degrees as the cube of its place.
	 */
	PERIHELION_API TConstArrayView<FPaCabinet> PaCabinets();

	/**
	 * The roof girders' x.
	 */
	PERIHELION_API TConstArrayView<double> RoofGirders();

	/**
	 * The centres of the crossed brace pairs between neighbouring girders, 10 bays by 12 rows.
	 */
	PERIHELION_API TConstArrayView<FVector> RoofBraces();

	/**
	 * The wall columns' z along each side.
	 */
	PERIHELION_API TConstArrayView<double> WallColumns();

	/**
	 * The six washes over the audience.
	 */
	PERIHELION_API TConstArrayView<FWash> Washes();

	/**
	 * The three wing baffles, 65 by 2.56 m, rising toward the audience.
	 */
	PERIHELION_API TConstArrayView<FPanel> Baffles();

	/**
	 * The roof spines' x.
	 */
	PERIHELION_API TConstArrayView<double> Spines();

	/**
	 * The z of each carrier beam under the roof: one wherever a pick hangs.
	 */
	PERIHELION_API TConstArrayView<double> Carriers();

	/**
	 * A hoist cable's transform in the stage plan for its carrier's state: a unit length along y, centred between the
	 * pin (carried by `RigLayout::CarrierTransform`) and the anchor, aimed at the anchor and scaled to reach it.
	 */
	PERIHELION_API FTransform CableTransform(const FHoist& Hoist, const FTrussState& Carrier);
}

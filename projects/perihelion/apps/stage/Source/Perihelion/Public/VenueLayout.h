#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The venue's design sheet: where the hall's large rigid structure stands and how large it is, in the stage plan's
 * frame (metres; x across the stage toward house right, y up, z toward the audience; angles in degrees), measured from
 * the Perihelion design reference (`reference/Perihelion.html` and its frames). The Generator builds the meshes from it
 * and the venue part places them by it, so the two cannot disagree; everything crosses into Unreal's world through
 * `StageSpace`. The rails and flown battens stand where the lighting plot (`RigLayout`) puts them.
 */
namespace Perihelion::VenueLayout
{
	// The hall.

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
	 * The depth of their middle.
	 */
	inline constexpr double HallMiddle = (UpstageEnd + HallEnd) / 2.0;

	/**
	 * The back wall: 66 m wide, 24 m tall, 56 cm thick, its face at `BackWall`.
	 */
	inline constexpr double BackWallWidth = 66.0;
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
	 * The floor's width and thickness, its top at 0.
	 */
	inline constexpr double FloorWidth = 94.0;
	inline constexpr double FloorThickness = 0.24;

	/**
	 * The rake of the rear stalls: it starts at z 49, rises 7.6 cm per metre toward the back wall, 64 m wide and 28 cm
	 * thick.
	 */
	inline constexpr double RakeStart = 49.0;
	inline constexpr double RakeSlope = 0.076;
	inline constexpr double RakeWidth = 64.0;
	inline constexpr double RakeThickness = 0.28;

	/**
	 * The balconies: three bands 1.3 m tall, 4 m apart from 4 m up, each lit by a strip along its lip.
	 */
	inline constexpr int32 BalconyCount = 3;
	inline constexpr double FirstBalconyHeight = 4.0;
	inline constexpr double BalconySpacing = 4.0;

	/**
	 * The back wall's balconies run 88 m across, into the side walls' balconies.
	 */
	inline constexpr double BackBalconyWidth = 88.0;

	/**
	 * The balconies run along the side walls from z 5 to the back wall.
	 */
	inline constexpr double SideBalconyStart = 5.0;

	// The stage.

	/**
	 * The stage platform: 83 m wide, 23 m deep, its deck's top 1.47 m above the hall floor, centred 6 m upstage.
	 */
	inline constexpr double PlatformWidth = 83.0;
	inline constexpr double PlatformDepth = 23.0;
	inline constexpr double DeckTop = 1.47;
	inline constexpr double PlatformCentreZ = -6.0;

	/**
	 * The deck's panels: 2 by 1 m stage platforms, 10 cm thick, laid long side across the stage in rows from the
	 * downstage edge, the two outermost of each row cut to 1.5 m so the joints run symmetric about the centre line.
	 */
	inline constexpr double DeckPanelLength = 2.0;
	inline constexpr double DeckPanelWidth = 1.0;
	inline constexpr double DeckPanelThickness = 0.1;

	/**
	 * The rubber nosing along the deck's downstage lip: an angle 3 cm onto the deck and 5 cm down its face, 4 mm thick.
	 */
	inline constexpr double NosingTop = 0.03;
	inline constexpr double NosingFace = 0.05;
	inline constexpr double NosingThickness = 0.004;

	/**
	 * How much wider and taller a display frame is than the face it holds: 7.6 cm across and 8.5 cm up, its edge 4.25
	 * cm below the face's foot.
	 */
	inline constexpr double DisplayFrameMarginAcross = 0.076;
	inline constexpr double DisplayFrameMarginUp = 0.085;

	/**
	 * The height of the LED wall's centre and every wing's (the design's 10 m): the wall's display frame stands on the
	 * deck, so the wall, the tallest of them, keeps its frame out of the deck, and every wing shares the wall's centre
	 * line.
	 */
	inline constexpr double ScreenCentreHeight = DeckTop + (Backdrop::WallHeight + DisplayFrameMarginUp) / 2.0;

	/**
	 * The booth's LED front panel in tiles: 18 across and 4 up, 9 by 2 m (the design's 8.9 by 1.87 m panel in whole
	 * tiles).
	 */
	inline constexpr int32 BoothScreenTilesAcross = 18;
	inline constexpr int32 BoothScreenTilesHigh = 4;

	/**
	 * The booth's panel's width and height, metres.
	 */
	inline constexpr double BoothScreenWidth = BoothScreenTilesAcross * Backdrop::TileSize;
	inline constexpr double BoothScreenHeight = BoothScreenTilesHigh * Backdrop::TileSize;

	/**
	 * The booth's desk, the top of its block (the design's 3.4 m): the panel's display frame stands on the deck and the
	 * panel's top is flush with the desk.
	 */
	inline constexpr double BoothDeskTop = DeckTop + DisplayFrameMarginUp / 2.0 + BoothScreenHeight;

	/**
	 * The top of the booth's riser behind the block, where the performer stands: the desk is 95.3 cm above it, a
	 * standing worktop's height.
	 */
	inline constexpr double BoothRiserTop = BoothDeskTop - 0.953;

	/**
	 * The DJ booth's block (9 m across and 1.33 m deep, its edges rounded 4.7 cm), standing on the deck up to the desk,
	 * whose front face is the booth's LED panel (`BoothScreen`).
	 */
	inline const FVector BoothBlockCentre(0.0, (DeckTop + BoothDeskTop) / 2.0, -2.365);
	inline const FVector BoothBlockSize(BoothScreenWidth, BoothDeskTop - DeckTop, 1.33);
	inline constexpr double BoothBlockEdgeRadius = 0.047;

	/**
	 * The truss's section and members: the stage's standard box truss and the two slimmer sections of the wing towers
	 * and the laser stands.
	 */
	enum class ETrussSection : uint8
	{
		/**
		 * 52 by 56 cm between chord centres, chords of 72 mm.
		 */
		Standard,

		/**
		 * 37.4 by 38.1 cm, a tower's section.
		 */
		Tower,

		/**
		 * 40.6 by 42.6 cm, a laser stand's section.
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
		 * The chords' and the braces' radii.
		 */
		double ChordRadius = 0.0;
		double DiagonalRadius = 0.0;
		double CrossRadius = 0.0;
		double VerticalRadius = 0.0;
	};

	/**
	 * The measurements of a section.
	 */
	PERIHELION_API FTrussSection TrussSection(ETrussSection Section);

	/**
	 * The conical couplers at a truss's chord ends: sleeves 8 cm long, their radius 1.3 times the chord's, each held to
	 * the next truss's by a spigot pin across it.
	 */
	inline constexpr double TrussCouplerLength = 0.08;
	inline constexpr double TrussCouplerWidening = 1.3;

	/**
	 * A coupler's spigot pin: 12 mm across, standing 12 mm out of the coupler on each side, its head on one end and its
	 * R-clip through the other.
	 */
	inline constexpr double TrussPinRadius = 0.006;
	inline constexpr double TrussPinStandOut = 0.012;

	/**
	 * A kind of truss: its length and its section, which is one mesh.
	 */
	struct FTrussType
	{
		double Length = 0.0;
		ETrussSection Section = ETrussSection::Standard;

		bool operator==(const FTrussType& Other) const = default;
	};

	/**
	 * One truss in the venue: its kind, its centre in its carrier's frame, its roll about z (degrees; 90 stands it
	 * upright) and what carries it.
	 */
	struct FTruss
	{
		FTrussType Type;

		/**
		 * Its centre in its carrier's frame (`RigLayout::CarrierTransform`): in the hall's for a fixed truss, the
		 * carrier's own centre for a rail's or flown batten's.
		 */
		FVector Centre = FVector::ZeroVector;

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
	 * A hang bar: a truss hung from seven hoists under the roof, its drops 1.5 m in from its ends.
	 */
	struct FHangBar
	{
		double Height = 0.0;
		double Z = 0.0;
		double Length = 0.0;
	};

	/**
	 * A hoist: a cable from a pin on a rail or flown batten (in its carrier's frame) to its anchor under the roof (in
	 * the hall).
	 */
	struct FHoist
	{
		ECarrier Carrier = ECarrier::Rail;
		int32 CarrierIndex = 0;
		FVector Pin = FVector::ZeroVector;
		FVector Anchor = FVector::ZeroVector;
	};

	/**
	 * A flat face (a screen, a baffle, a glow panel): its centre and its width and height.
	 */
	struct FPanel
	{
		FVector Centre = FVector::ZeroVector;
		double Width = 0.0;
		double Height = 0.0;
	};

	/**
	 * One PA cabinet: its centre and how far it is tilted down (degrees about x).
	 */
	struct FPaCabinet
	{
		FVector Centre = FVector::ZeroVector;
		double TiltDegrees = 0.0;
	};

	/**
	 * A wash over the audience: its canopy beam's height, its depth and its length.
	 */
	struct FWash
	{
		double Height = 0.0;
		double Z = 0.0;
		double Length = 0.0;
	};

	// The rig's structure.

	/**
	 * The hoists: two on every rail and every flown batten.
	 */
	inline constexpr int32 HoistCount = 2 * (RailCount + FlownBattenCount);

	/**
	 * Where the hoists' anchors hang under the roof, and the roof trusses' and carriers' height.
	 */
	inline constexpr double AnchorHeight = 22.34;
	inline constexpr double RoofHeight = 23.0;

	/**
	 * The roof trusses: 11, 96 m long, every 8 m from z -14.
	 */
	inline constexpr int32 RoofTrussCount = 11;
	inline constexpr double RoofTrussLength = 96.0;
	inline constexpr double FirstRoofTrussZ = -14.0;
	inline constexpr double RoofTrussSpacing = 8.0;

	/**
	 * The roof girders: 11 along the hall, every 6 m across, with crossed braces between them every 8 m from z -16.
	 */
	inline constexpr int32 RoofGirderCount = 11;
	inline constexpr double RoofGirderSpacing = 6.0;
	inline constexpr double FirstRoofBraceZ = -16.0;
	inline constexpr double RoofBraceSpacing = 8.0;
	inline constexpr double RoofBraceRise = 1.1;
	inline constexpr double RoofBraceRadius = 0.085;

	/**
	 * The wall columns: 17 along each side wall, every 5.25 m from z -14.75.
	 */
	inline constexpr int32 WallColumnCount = 17;
	inline constexpr double FirstWallColumnZ = -14.75;
	inline constexpr double WallColumnSpacing = 5.25;

	/**
	 * The roof spines: six linear LED fixtures 42 m long at x ±6, ±18, ±30, centred at z 49.
	 */
	inline constexpr double SpineHeight = 22.255;
	inline constexpr double SpineCentreZ = 49.0;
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
	 * A rail's or flown batten's LED screen, tiles across and high: 9 by 1 m (the design's 8.95 by .8 m rail strip and
	 * 8.96 by .98 m batten screens in whole tiles).
	 */
	inline constexpr int32 CarrierScreenTilesAcross = 18;
	inline constexpr int32 CarrierScreenTilesHigh = 2;

	/**
	 * The height of a rail screen's bottom edge over its truss's axis, metres, as the design has it.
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

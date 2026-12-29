#pragma once

#include "CoreMinimal.h"

#include "VenueLayout.h"

/**
 * The hall's design sheet (`projects/perihelion/docs/design-sheet/hall.md`): the building round the stage,
 * in the stage plan's frame (metres; x across the stage toward house right, y up, z toward the audience).
 * Its steel roof carries the rig, its stands are its walls to the eye, and its outer walls close it behind
 * them. The Generator shapes the hall's meshes by these measures and the hall's part places them by
 * `Pieces`, so the two cannot disagree. The floor, the rake and the rig are `VenueLayout`'s.
 *
 * A bay of a stand is modelled in the stand's own frame: x from the front of the fascia
 * outward, y from the middle of the fascia up, z along the stand from the bay's middle.
 */
namespace Perihelion::HallLayout
{
	/**
	 * How far the outer walls' inner faces stand off the centre line.
	 */
	inline constexpr double OuterWall = 49.5;

	/**
	 * The underside of the roof's deck, open to the hall.
	 */
	inline constexpr double DeckHeight = 32.4;

	/**
	 * The main trusses, which span the hall from column to column.
	 */
	inline constexpr int32 MainTrussCount = 12;

	/**
	 * The depth of the main truss furthest upstage: each stands over a roof truss of the rig, the last behind them all.
	 */
	inline constexpr double FirstMainTrussZ = -14.0;

	/**
	 * The distance from one main truss to the next, toward the audience.
	 */
	inline constexpr double MainTrussSpacing = 8.0;

	/**
	 * How far a main truss reaches off the centre line, to the faces of its columns.
	 */
	inline constexpr double MainTrussReach = 48.9;

	/**
	 * The height of a main truss's bottom chord's axis.
	 */
	inline constexpr double BottomChord = 24.5;

	/**
	 * The height of a main truss's top chord's axis, 7.4 m over the bottom's.
	 */
	inline constexpr double TopChord = 31.9;

	/**
	 * The chords' H section, as wide as it is high.
	 */
	inline constexpr double ChordSize = 0.4;

	/**
	 * The posts' and diagonals' H section, along the truss's length.
	 */
	inline constexpr double MemberSize = 0.3;

	/**
	 * How far the posts' and diagonals' section reaches through the truss, between the chords' flanges.
	 */
	inline constexpr double MemberDepth = 0.35;

	/**
	 * The distance between a main truss's posts, between the rigging grid's beams and between the deck's purlins.
	 */
	inline constexpr double PanelWidth = 6.0;

	/**
	 * How many of the posts stand on either side of the middle one.
	 */
	inline constexpr int32 PostsPerSide = 8;

	/**
	 * How many of the rigging grid's beams lie on either side of the middle one.
	 */
	inline constexpr int32 RiggingBeamsPerSide = 7;

	/**
	 * The section of a rigging beam, which lies under the main trusses' bottom chords.
	 */
	inline constexpr double RiggingBeamSize = 0.3;

	/**
	 * The underside of the rigging grid, what everything the show flies hangs from: the hall's clear height.
	 */
	inline constexpr double GridUnderside = VenueLayout::CeilingHeight;

	/**
	 * The depth of the trapezoidal sheet the deck is made of.
	 */
	inline constexpr double DeckDepth = 0.135;

	/**
	 * The deck's bays along the hall, each as deep as a sheet's piece.
	 */
	inline constexpr int32 DeckBays = 12;

	/**
	 * How deep a bay of the deck is along the hall.
	 */
	inline constexpr double DeckBayDepth = VenueLayout::HallLength / DeckBays;

	/**
	 * The distance from one rib of the deck to the next: 27 to a bay.
	 */
	inline constexpr double DeckRibPitch = DeckBayDepth / 27.0;

	/**
	 * A smoke vent's opening in the deck, across the hall.
	 */
	inline constexpr double VentWidth = 2.0;

	/**
	 * A smoke vent's opening in the deck, along the hall.
	 */
	inline constexpr double VentDepth = 1.5;

	/**
	 * How far the columns' axes stand off the centre line, one beside each end of a main truss.
	 */
	inline constexpr double ColumnAxis = 49.2;

	/**
	 * The distance between the posts of the upstage and the back wall.
	 */
	inline constexpr double GablePostSpacing = 9.0;

	/**
	 * How far off the centre line the fronts of the side stands' fascias stand.
	 */
	inline constexpr double StandFront = 32.0;

	/**
	 * The front of the back stands' fascias.
	 */
	inline constexpr double BackStandFront = 72.1;

	/**
	 * Where the side stands' seats begin; from there to the apron's edge stands a closed stair tower.
	 */
	inline constexpr double StandStart = 8.1;

	/**
	 * The bays of a stand, along a side or across the back.
	 */
	inline constexpr int32 StandBays = 8;

	/**
	 * A stand's bay from the middle of one aisle to the middle of the next.
	 */
	inline constexpr double StandBayWidth = 8.0;

	/**
	 * The depth of a stand's row.
	 */
	inline constexpr double RowDepth = 0.8;

	/**
	 * How far behind the fascia's front a stand's first row begins.
	 */
	inline constexpr double FirstRow = 0.2;

	/**
	 * The first row's floor under the middle of its fascia, so the fascia's top guards it.
	 */
	inline constexpr double FirstRowDrop = 0.25;

	/**
	 * How high a fascia is, its middle at its level's height.
	 */
	inline constexpr double FasciaHeight = 1.3;

	/**
	 * How deep the way behind a stand's last row is, on that row's floor.
	 */
	inline constexpr double WalkwayDepth = 2.0;

	/**
	 * The width of an aisle between two bays.
	 */
	inline constexpr double AisleWidth = 1.2;

	/**
	 * How high the guards at an edge stand over the floor they guard.
	 */
	inline constexpr double GuardHeight = 1.1;

	/**
	 * One stand's rows: a balcony's or the upper tier's.
	 */
	struct FStand
	{
		/**
		 * How many rows it has.
		 */
		int32 Rows = 0;

		/**
		 * How much higher each row's floor lies than the last.
		 */
		double RowRise = 0.0;

		/**
		 * The steps an aisle takes from one row to the next.
		 */
		int32 StepsPerRow = 0;

		/**
		 * The height of a row's floor over the middle of the fascia; the rows are counted from 0.
		 */
		constexpr double Floor(const int32 Row) const
		{
			return RowRise * Row - FirstRowDrop;
		}

		/**
		 * Where a row of any stand begins behind the front of the fascia.
		 */
		static constexpr double Front(const int32 Row)
		{
			return FirstRow + RowDepth * Row;
		}

		/**
		 * Where the wall behind the way at the stand's back stands.
		 */
		constexpr double Back() const
		{
			return Front(Rows) + WalkwayDepth;
		}
	};

	/**
	 * A balcony: the lower two of the side stands and all three at the back.
	 */
	inline constexpr FStand Balcony{.Rows = 4, .RowRise = 0.32, .StepsPerRow = 2};

	/**
	 * The upper tier over each side's third fascia, which climbs to the outer wall.
	 */
	inline constexpr FStand UpperTier{.Rows = 16, .RowRise = 0.48, .StepsPerRow = 3};

	/**
	 * The row a vomitory's floor lies level with, the first it takes out of the upper tier.
	 */
	inline constexpr int32 VomitoryFirstRow = 5;

	/**
	 * The first row that runs on over a vomitory.
	 */
	inline constexpr int32 VomitoryEndRow = 10;

	/**
	 * The clear width of a vomitory and of an exit through the wall beside the floor.
	 */
	inline constexpr double ExitWidth = 2.4;

	/**
	 * The clear width of a portal, an exit from the floor through the first back balcony.
	 */
	inline constexpr double PortalWidth = 3.6;

	/**
	 * The clear height of every door.
	 */
	inline constexpr double DoorHeight = 2.1;

	/**
	 * How far off the centre line the wall under the first balcony stands, at the audience floor's sides.
	 */
	inline constexpr double FloorWall = VenueLayout::SideWall;

	/**
	 * The bays of a side whose floor wall has an exit, from the stage on; beside
	 * the last two the rake has risen too far for a door under the balcony.
	 */
	inline constexpr int32 SideExitBays = 6;

	/**
	 * How far below its lid the inside of a back portal ends over the middle of the first balcony's fascia.
	 */
	inline constexpr double PortalHead = 0.2;

	/**
	 * The top of the drapes beside and behind the stage, on their track.
	 */
	inline constexpr double DrapeTop = 21.0;

	/**
	 * The depth of the drape behind the stage.
	 */
	inline constexpr double UpstageDrapeZ = -19.4;

	/**
	 * How far off the centre line the drapes beside the stage hang: past the platform's ends and everything the rig
	 * hangs over it, straight under the outermost beams of the rigging grid.
	 */
	inline constexpr double SideDrape = 42.0;

	/**
	 * Where the drapes beside the stage end, against the stair towers.
	 */
	inline constexpr double SideDrapeEnd = 5.6;

	/**
	 * The width of one panel of drape as it hangs, pleated.
	 */
	inline constexpr double DrapePanelWidth = 3.0;

	/**
	 * The different falls of the drape's cloth, so no two neighbours hang alike.
	 */
	inline constexpr int32 DrapeVariants = 3;

	/**
	 * The width of an exit sign's housing past its lit face, both sides together.
	 */
	inline constexpr double ExitSignMargin = 0.05;

	/**
	 * How deep an exit sign's housing is behind its face.
	 */
	inline constexpr double ExitSignDepth = 0.09;

	/**
	 * The height the roof's catwalks are walked on at.
	 */
	inline constexpr double CatwalkHeight = 26.2;

	/**
	 * The clear width of a catwalk.
	 */
	inline constexpr double CatwalkWidth = 0.9;

	/**
	 * The distance from one house light to the next along a catwalk, and the length of a piece of catwalk.
	 */
	inline constexpr double CatwalkPiece = 4.0;

	/**
	 * The ducts' diameter.
	 */
	inline constexpr double DuctDiameter = 1.25;

	/**
	 * The height of the ducts' axes, over the catwalks and under the main trusses' diagonals.
	 */
	inline constexpr double DuctHeight = 28.6;

	/**
	 * The length of a piece of duct.
	 */
	inline constexpr double DuctPiece = 3.0;

	/**
	 * What a house light of 220 W gives, lumens.
	 */
	inline constexpr double HouseLightLumens = 28600.0;

	/**
	 * Half the angle a house light's reflector spreads its light over, degrees.
	 */
	inline constexpr double HouseLightSpread = 34.0;

	/**
	 * Half the angle inside which that light is even, degrees.
	 */
	inline constexpr double HouseLightEven = 12.0;

	/**
	 * The share of a house light's light that leaves upward through the vents of
	 * its reflector and shows the roof: an estimate, for which no source was read.
	 */
	inline constexpr double HouseLightSpill = 0.1;

	/**
	 * What a batten of light under a balcony gives, lumens.
	 */
	inline constexpr double BalconyLightLumens = 2500.0;

	/**
	 * What the twin batten in a vomitory gives, lumens: it burns through the show, and shows the mouth in a dark look.
	 */
	inline constexpr double VomitoryLightLumens = 9000.0;

	/**
	 * Where that batten hangs in the upper tier's bay: under the rows over the mouth, behind the wall that guards them.
	 */
	inline const FVector VomitoryLightPlace(FStand::Front(VomitoryEndRow) + 1.1, UpperTier.Floor(VomitoryEndRow) - 0.24, 0.0);

	/**
	 * How deep, how wide and how high the piece of concourse behind an open door is.
	 */
	inline const FVector ConcourseSize(3.0, 2.7, 3.0);

	/**
	 * How thick the wall behind a balcony is.
	 */
	inline constexpr double BalconyWallThickness = 0.2;

	/**
	 * The side of the square panel of light in the concourse's ceiling.
	 */
	inline constexpr double ConcoursePanel = 0.6;

	/**
	 * What that panel gives, lumens: a 600 by 600 panel of 36 W, which leaves the 100 lux of a corridor on the floor.
	 */
	inline constexpr double ConcourseLightLumens = 3600.0;

	/**
	 * Where the panel's light leaves it, from the threshold of an open door.
	 */
	inline const FVector ConcourseLightPlace(BalconyWallThickness + ConcourseSize.X / 2.0, ConcourseSize.Y - 0.03, 0.0);

	/**
	 * How wide the control room is that hangs over the way behind the last back balcony, across the hall.
	 */
	inline constexpr double ControlRoomWidth = 18.0;

	/**
	 * How far behind its balcony's front the control room starts: over the last row.
	 */
	inline constexpr double ControlRoomFront = 2.9;

	/**
	 * The undersides of the control room's beams, over the middle of its balcony's fascia.
	 */
	inline constexpr double ControlRoomUnderside = 3.05;

	/**
	 * The control room's floor, over the same height.
	 */
	inline constexpr double ControlRoomFloor = 3.3;

	/**
	 * Its window's sill.
	 */
	inline constexpr double ControlRoomSill = 3.9;

	/**
	 * Its window's head.
	 */
	inline constexpr double ControlRoomHead = 5.5;

	/**
	 * Its top.
	 */
	inline constexpr double ControlRoomTop = 6.0;

	/**
	 * What each of its three lamps gives, lumens, turned down for a show: 40 lux, so its grey walls stand at some 3
	 * nits behind the glass. An estimate, for which no source was read.
	 */
	inline constexpr double ControlRoomLightLumens = 1300.0;

	/**
	 * A catwalk: a level way through the roof's steel from one point to another.
	 */
	struct FCatwalk
	{
		/**
		 * Where it starts, on its floor's middle.
		 */
		FVector Start = FVector::ZeroVector;

		/**
		 * Where it ends.
		 */
		FVector End = FVector::ZeroVector;
	};

	/**
	 * A mesh of the hall and where it stands.
	 */
	struct FPiece
	{
		/**
		 * The name of the stage's piece.
		 */
		FString Name;

		/**
		 * The mesh, as `StageAssets` names it.
		 */
		FString Mesh;

		/**
		 * Where each of its instances stands in the stage plan.
		 */
		TArray<FTransform> Places;

		/**
		 * Whether it takes part in the light that bounces round the hall; what repeats by the thousand only casts and
		 * stops light, so its small faces do not crowd the bounce's cache.
		 */
		bool bBouncesLight = true;

		/**
		 * Whether it is a lamp's lit face, which is only there while the working light burns.
		 */
		bool bIsWorkingLight = false;

		/**
		 * Whether it is clear glass, which light passes and people look through.
		 */
		bool bIsGlass = false;
	};

	/**
	 * An exit from the audience floor.
	 */
	struct FExit
	{
		/**
		 * The middle of its threshold.
		 */
		FVector Threshold = FVector::ZeroVector;

		/**
		 * Its clear width.
		 */
		double Width = 0.0;
	};

	/**
	 * How high the threshold of a side's exit lies in a bay: the rake's height at the bay's middle.
	 */
	PERIHELION_API double SideThreshold(int32 Bay);

	/**
	 * The main trusses' depths.
	 */
	PERIHELION_API TConstArrayView<double> MainTrusses();

	/**
	 * How far off the centre line each beam of the rigging grid lies.
	 */
	PERIHELION_API TConstArrayView<double> RiggingBeams();

	/**
	 * Where the slings of the rig's roof trusses leave the rigging grid, eight to a truss.
	 */
	PERIHELION_API TConstArrayView<FVector> RoofTrussSlings();

	/**
	 * Where the rods of the carrier beams leave the rigging grid, seven to a beam.
	 */
	PERIHELION_API TConstArrayView<FVector> CarrierRods();

	/**
	 * Where the spine LEDs' wires leave the rigging grid.
	 */
	PERIHELION_API TConstArrayView<FVector> SpineWires();

	/**
	 * The roof's catwalks: four along the hall, and three across it that join them.
	 */
	PERIHELION_API TConstArrayView<FCatwalk> Catwalks();

	/**
	 * Where the house lights hang under the catwalks, one to each piece: the middle of each one's glass, looking down.
	 */
	PERIHELION_API TConstArrayView<FVector> HouseLights();

	/**
	 * Which of the house lights burn as the hall's working light: every third along each catwalk, from its middle, far
	 * enough apart that each keeps a pool and a shadow of its own.
	 */
	PERIHELION_API TConstArrayView<FVector> WorkingLights();

	/**
	 * The battens of light under the balconies: each one's place, its length along z.
	 */
	PERIHELION_API TConstArrayView<FTransform> BalconyLights();

	/**
	 * The doors behind the side balconies that stand open in a show: each one's
	 * place, the middle of its threshold on the wall's face, x through the door.
	 */
	PERIHELION_API TConstArrayView<FTransform> OpenDoors();

	/**
	 * Where the control room stands: the frame of its balcony, from the middle of the fascia's front outward along x.
	 */
	PERIHELION_API FTransform ControlRoom();

	/**
	 * Where the control room's lamps shine down from.
	 */
	PERIHELION_API TConstArrayView<FVector> ControlRoomLights();

	/**
	 * What sets an instance of a mesh of the hall apart from its neighbours, 0 to 1: the surfaces shift their stains
	 * and their shade by it, so no two bays, seats or doors have worn alike.
	 */
	PERIHELION_API double Variety(FStringView Mesh, int32 Instance);

	/**
	 * The lights in the vomitories: each one's place, its length along z.
	 */
	PERIHELION_API TConstArrayView<FTransform> VomitoryLights();

	/**
	 * The exits from the audience floor: one in each of the first six bays a side and four portals at the back.
	 */
	PERIHELION_API TConstArrayView<FExit> FloorExits();

	/**
	 * The exit signs' lit faces: each one's middle, turned so that its z axis looks the way the face does.
	 */
	PERIHELION_API TConstArrayView<FTransform> ExitSigns();

	/**
	 * Every mesh of the hall with its instances.
	 */
	PERIHELION_API TConstArrayView<FPiece> Pieces();
}

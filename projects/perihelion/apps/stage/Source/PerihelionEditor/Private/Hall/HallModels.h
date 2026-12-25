#pragma once

#include "CoreMinimal.h"

#include "HallLayout.h"
#include "Kernel/PlanModel.h"

/**
 * The hall's meshes, each modelled from the design sheet (`HallLayout`) in the stage plan's frame, or in a stand's own
 * for its bays, and drawn by `ESurface`.
 */
namespace Perihelion::HallModels
{
	/**
	 * The material ids of the hall's meshes.
	 */
	enum class ESurface : uint8
	{
		/**
		 * The roof's and the walls' painted steel.
		 */
		RoofSteel,

		/**
		 * The roof's deck seen from below.
		 */
		Deck,

		/**
		 * The outer walls' ribbed sheet.
		 */
		Liner,

		/**
		 * Fair-faced concrete.
		 */
		Concrete,

		/**
		 * The stands' precast terraces.
		 */
		Terrace,

		/**
		 * The acoustic panels behind the balconies.
		 */
		Panel,

		/**
		 * The drapes' cloth.
		 */
		Drape,

		/**
		 * Galvanised steel.
		 */
		Zinc,

		/**
		 * Matte black paint: housings, rails and lids.
		 */
		Black,

		/**
		 * The seats' shells.
		 */
		Seat,

		/**
		 * The doors' paint.
		 */
		Door,

		/**
		 * The step lights' lit lenses.
		 */
		StepLens,

		/**
		 * The lit glass of the hall's lamps.
		 */
		LampLens,

		/**
		 * The panes of the shut doors, the lit corridor showing through.
		 */
		DoorPane,

		/**
		 * The faces of the control room's screens.
		 */
		ControlRoomScreen,
	};

	/**
	 * How many surfaces there are.
	 */
	inline constexpr int32 SurfaceCount = 15;

	/**
	 * An H section drawn as an outline about its middle: its two flanges at the bottom and the top, its web between.
	 */
	TArray<FVector2D> HSection(double Width, double Height, double Web, double Flange);

	/**
	 * A plain bar of a size centred on a point, its edges left sharp: for what no camera comes near enough to see a
	 * rounding of.
	 */
	void Bar(FPlanModel& Model, const FVector& Centre, const FVector& Size, ESurface Surface);

	/**
	 * A round tube from one point to another, built of pieces where it runs far (`FPlanModel::LongestWhole`).
	 */
	void Tube(FPlanModel& Model, const FVector& Start, const FVector& End, double Radius, ESurface Surface);

	/**
	 * A main truss at z 0: its chords, posts and diagonals in H sections, plates bolted over its nodes, its splices and
	 * its bearings on the columns.
	 */
	FPlanModel MainTruss();

	/**
	 * A beam of the rigging grid at x 0, along z about its middle, with the plates it is bolted to the trusses by.
	 */
	FPlanModel RiggingBeam();

	/**
	 * The crossed pair of tubes between two main trusses 4 m either side of z 0, from chord to chord.
	 */
	FPlanModel TrussBrace();

	/**
	 * The crossed pair of tubes across one panel between two main trusses' top chords, about x 0 and z 0.
	 */
	FPlanModel ChordBrace();

	/**
	 * A purlin at x 0, along z about its middle, on the main trusses' top chords.
	 */
	FPlanModel Purlin();

	/**
	 * A piece of the deck between two purlins, its ribs across the hall.
	 */
	FPlanModel RoofDeck();

	/**
	 * The same piece with a smoke vent in its middle: the kerb round the opening and the shut lid on it.
	 */
	FPlanModel RoofVent();

	/**
	 * A house right column at z 0, from its foot plate to the main truss it carries.
	 */
	FPlanModel HallColumn();

	/**
	 * A post of the upstage or the back wall at x 0, the wall's face at z 0 and the hall toward z.
	 */
	FPlanModel GablePost();

	/**
	 * The house right outer wall about z 0: the ribbed sheet with the rails that hold it.
	 */
	FPlanModel WallSheet();

	/**
	 * A piece of catwalk along x about its middle, its floor's top at y 0: an open grating between two channels, its
	 * toe boards and handrails, the hangers it hangs from the purlins by and the cable tray under it. Its rails stop
	 * short of its far end (+x) on the front side (+z), on the back side or on both, where another way joins it there.
	 */
	FPlanModel Catwalk(bool bOpensToFront, bool bOpensToBack);

	/**
	 * The rail across the end of a catwalk, at x 0.
	 */
	FPlanModel CatwalkEnd();

	/**
	 * A house light, the middle of its glass at the origin, looking down.
	 */
	FPlanModel HouseLight();

	/**
	 * A batten of light under a balcony, along z, its cover's underside at y 0.
	 */
	FPlanModel BalconyLight();

	/**
	 * The lit glass of a house light, a finger under the glass itself.
	 */
	FPlanModel HouseLightLens();

	/**
	 * The lit cover of a batten of light under a balcony, just under the cover itself.
	 */
	FPlanModel BalconyLightLens();

	/**
	 * A length of spiral duct along z about its middle, with the joint to the next and its hanger.
	 */
	FPlanModel Duct(ESurface Surface);

	/**
	 * A nozzle on a duct whose axis runs along z through the origin, turned down and toward x's negative side.
	 */
	FPlanModel DuctNozzle(ESurface Surface);

	/**
	 * A sprinkler branch at x 0, along z about its middle, with its heads.
	 */
	FPlanModel SprinklerBranch();

	/**
	 * A clamp on a flange of a rigging beam, whose underside lies at y 0 and whose width runs along x.
	 */
	FPlanModel BeamClamp();

	/**
	 * A sling's basket round a truss's chord along x through the origin.
	 */
	FPlanModel ChordBasket();

	/**
	 * A piece of a drape's track along x, the cloth's top at y 0.
	 */
	FPlanModel DrapeTrack();

	/**
	 * A panel of drape about x 0, from its foot at y 0 to its top, its folds as the variant falls.
	 */
	FPlanModel Drape(int32 Variant);

	/**
	 * The lit faces of the strips under the nosings of a stand's bay.
	 */
	FPlanModel StepLights(const HallLayout::FStand& Stand);

	/**
	 * A bay of a balcony: its fascia with the rail on it, its rows on their rakers and its half aisles' steps.
	 */
	FPlanModel BalconyBay();

	/**
	 * A bay of the first back balcony over a portal: the way through it, with its walls and its lid in the place of the
	 * first two rows.
	 */
	FPlanModel PortalBay();

	/**
	 * The wall behind a bay of a balcony, up to a height over the middle of its fascia, with a doorway through its
	 * middle where a door stands open.
	 */
	FPlanModel BalconyWall(double Top, bool bHasDoorway);

	/**
	 * The piece of concourse an open door shows, from the middle of the door's threshold: its floor, walls and ceiling,
	 * the door's frame and the leaf that stands open in it.
	 */
	FPlanModel Concourse();

	/**
	 * The control room over a balcony's last row, in the balcony's frame: its floor on open beams, its walls and roof,
	 * the window's bars leaning out over the hall, and the desk behind it with its screens and chairs.
	 */
	FPlanModel ControlRoom();

	/**
	 * The panes of that window, a single face each: drawn with one material, id 0.
	 */
	FPlanModel ControlRoomGlass();

	/**
	 * The lit panel in that piece's ceiling, from the same place.
	 */
	FPlanModel ConcourseLight();

	/**
	 * A bay of the upper tier, with a vomitory in its middle where asked.
	 */
	FPlanModel UpperTierBay(bool bHasVomitory);

	/**
	 * A bay of the wall beside the audience floor, with an exit whose threshold lies at a height where one is given.
	 */
	FPlanModel FloorWallBay(TOptional<double> Threshold);

	/**
	 * The stair tower at the stage's end of a side's stands, side -1 (house left) or +1 (house right).
	 */
	FPlanModel StairTower(int32 Side);

	/**
	 * The stair core in the corner between the house right and the back stands.
	 */
	FPlanModel CornerCore();

	/**
	 * A row of seats along z, folded, their backs to the riser at x 0.
	 */
	FPlanModel SeatRow(int32 Seats, double Pitch);

	/**
	 * A door of a clear width in leaves, with its frame, its bars and its kick plates, in a wall whose face is at x 0:
	 * set back into an opening, or shut before a wall that runs on behind it.
	 */
	FPlanModel DoorSet(double Width, int32 Leaves, bool bIsSetBack);

	/**
	 * An exit sign's housing, its lit face at z 0.
	 */
	FPlanModel ExitSignHousing();
}

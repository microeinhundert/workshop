#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"
#include "VenueLayout.h"

/**
 * The venue's meshes, each modelled from the design sheet (`VenueLayout`) in the stage plan's frame. A mesh whose
 * comment names no materials of its own is drawn with the finishes.
 */
namespace Perihelion::VenueModels
{
	/**
	 * The material ids of `Hall`.
	 */
	enum class EHallSurface : int32
	{
		/**
		 * The floor and the rake at its back.
		 */
		Floor,

		/**
		 * The side walls.
		 */
		Wall,

		/**
		 * The ceiling.
		 */
		Ceiling,

		/**
		 * The back wall and the balconies.
		 */
		Black,
	};

	/**
	 * The material ids of `Platform`.
	 */
	enum class EPlatformSurface : int32
	{
		/**
		 * The understructure, the panels' frames and the booth's block.
		 */
		Black,

		/**
		 * The panels' tops.
		 */
		Deck,

		/**
		 * The nosing on the downstage lip.
		 */
		Rubber,
	};

	/**
	 * The material ids of `Screens`.
	 */
	enum class EScreen : int32
	{
		/**
		 * The LED panels: the wall, its wings and the booth's front.
		 */
		Led,

		/**
		 * The LED strips along the balconies' lips.
		 */
		Strip,

		/**
		 * The roof's LED spines.
		 */
		SpineLed,

		/**
		 * The LED canopies on the washes' beams.
		 */
		Canopy,

		/**
		 * The exit signs on the wall columns.
		 */
		ExitSign,
	};

	/**
	 * A box truss of a kind, centred on its length along x: four round chords, zigzag diagonals in its sides, braces
	 * across its top and bottom, verticals and closed end frames with couplers.
	 */
	FPlanModel Truss(const VenueLayout::FTrussType& Type);

	/**
	 * The fillet weld's size where a truss's brace meets its chord: the bead's thickness, metres.
	 */
	inline constexpr double WeldSize = 0.004;

	/**
	 * The points a fillet weld's bead runs through around a brace where it enters a chord whose axis runs along x
	 * through `OnChord`: the saddle where the two tubes meet, set out from both by a share of the bead's size, so it
	 * sits in the corner at any angle of the brace. Closed: the last point is the first.
	 */
	TArray<FVector> WeldSaddle(const FVector& OnChord, const FVector& Direction, double BraceRadius, double ChordRadius);

	/**
	 * A hoist cable, a round wire rope of unit length along y, centred.
	 */
	FPlanModel Cable();

	/**
	 * The display frames behind the LED wall and its wings, in the hall.
	 */
	FPlanModel Frames();

	/**
	 * A rail's LED strip frame and its hoist pins, about the rail's centre.
	 */
	FPlanModel RailStrip();

	/**
	 * A flown batten's two back-to-back screen frames, its hoist pins and its clamp plates, about the batten's centre.
	 */
	FPlanModel Batten();

	/**
	 * The fixed rigging steel: the carriers under the roof with their picks, the hang bars' drops, the LED wall's feet,
	 * the wing towers' feet, shelves and risers, the spine channels, the baffles' stiles and the washes' beams and
	 * mounts.
	 */
	FPlanModel Steel();

	/**
	 * One PA cabinet, centred, its grille in a metal trim and facing +z.
	 */
	FPlanModel PaCabinet();

	/**
	 * One PA array's rigging about the array's x: the roof plates, the pick rods, the hang bumper with its bridles and
	 * looms, and the link bars between its 15 cabinets.
	 */
	FPlanModel PaRigging();

	/**
	 * The hall: floor, rake, side walls, ceiling, back wall and balconies, drawn by `EHallSurface`.
	 */
	FPlanModel Hall();

	/**
	 * The stage platform: its black understructure, the deck of 2 by 1 m panels on it (their tops drawn as the deck,
	 * their rounded edges and frames black, so every joint reads), the rubber nosing along its downstage lip and the DJ
	 * booth's block, drawn by `EPlatformSurface`.
	 */
	FPlanModel Platform();

	/**
	 * One roof girder, the hall's length along z, centred: an I-section with its flanges.
	 */
	FPlanModel RoofGirder();

	/**
	 * One crossed pair of roof braces spanning the 6 m between two girders, centred.
	 */
	FPlanModel RoofBrace();

	/**
	 * One house-right wall column at z 0, with its corbel under the roof, its base and the housing of its exit sign,
	 * whose lit face is one of the `Screens`; mirrored for house left.
	 */
	FPlanModel WallColumn();

	/**
	 * One of the three wing baffles: a slatted panel on vertical frames, hanging from the middle of its top edge, drawn
	 * with one material, id 0.
	 */
	FPlanModel Baffle();

	/**
	 * The hall's emissive faces: LED wall, wings, booth panel, balcony strips, roof spines, wash canopies and exit
	 * signs, drawn by `EScreen` and without Nanite. Each face is laid out from its top left corner, u across and v
	 * down: the LED panels in metres, the others from 0 to 1.
	 */
	FPlanModel Screens();

	/**
	 * A rail's LED strip, about the rail's centre, drawn with one material, id 0, and laid out as `Screens` lays out an
	 * LED panel.
	 */
	FPlanModel RailScreen();

	/**
	 * A flown batten's two ribbon screens, facing out on both sides, about the batten's centre, drawn with one
	 * material, id 0, and laid out as `Screens` lays out an LED panel.
	 */
	FPlanModel BattenScreen();
}

#pragma once

#include "CoreMinimal.h"

#include "Perihelion/Private/Venue/VenueLayout.h"
#include "Venue/VenueModel.h"

/** The venue's meshes, each modelled from the design sheet (`VenueLayout`) in the stage plan's frame. */
namespace Perihelion::VenueModels
{
	// The rig (RiggingModels.cpp), drawn with the finishes.

	/** A box truss of a kind, centred on its length along x: four round chords, zigzag diagonals in its sides, braces across its top and bottom, verticals and closed end frames with couplers. */
	FVenueModel Truss(const VenueLayout::FTrussType& Type);

	/** A hoist cable, a round wire rope of unit length along y, centred. */
	FVenueModel Cable();

	/** The display frames behind the LED wall and its wings, in the hall. */
	FVenueModel Frames();

	/** A rail's LED strip frame and its hoist pins, about the rail's centre. */
	FVenueModel RailStrip();

	/** A flown batten's two back-to-back screen frames, its hoist pins and its clamp plates, about the batten's centre. */
	FVenueModel Batten();

	/** The fixed rigging steel: the carriers under the roof with their picks, the hang bars' drops, the LED wall's feet, the wing towers' feet, shelves and risers, the spine channels, the baffles' stiles and the washes' beams and mounts. */
	FVenueModel Steel();

	/** One PA cabinet, centred, its grille facing +z. */
	FVenueModel PaCabinet();

	/** One PA array's rigging about the array's x: the roof plates, the pick rods, the hang bumper with its bridles and looms, and the link bars between its 15 cabinets. */
	FVenueModel PaRigging();

	// The hall (HallModels.cpp).

	/** The hall: floor, rake, side walls, ceiling, back wall and balconies, drawn with the hall's materials. */
	FVenueModel Hall();

	/** The stage platform and the DJ booth's block, black. */
	FVenueModel Platform();

	/** One roof girder, the hall's length along z, centred: an I-section with its flanges. */
	FVenueModel RoofGirder();

	/** One crossed pair of roof braces spanning the 6 m between two girders, centred. */
	FVenueModel RoofBrace();

	/** One stage-right wall column at z 0, with its corbel under the roof, its base and its lit exit sign; mirrored for stage left. */
	FVenueModel WallColumn();

	/** The three wing baffles: slatted panels on vertical frames. */
	FVenueModel Baffles();

	// The emissive faces (ScreenModels.cpp), not Nanite.

	/** The hall's emissive faces: LED wall, wings, booth panel, balcony strips, roof spines and wash canopies. */
	FVenueModel Screens();

	/** A rail's LED strip, about the rail's centre. */
	FVenueModel RailScreen();

	/** A flown batten's two ribbon screens, facing out on both sides, about the batten's centre. */
	FVenueModel BattenScreen();

	/** The display frame of a face of a width and a height, centred on the face, its shell behind it: a rounded shell, edge tubes, a rib grid on its back and plates where the ribs cross. */
	FVenueModel DisplayFrame(double Width, double Height);
}

#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * How a laser look is aimed into the hall, for the score's programme and the opening's.
 */
namespace Perihelion::Score
{
	/**
	 * The lowest elevation at which a projector's light still clears the audience everywhere, degrees: aimed at the
	 * clearance over the back of the raked stalls, which every line from the stage crosses last.
	 */
	double GrazingElevation(const FLaserProjector& Projector);

	/**
	 * A look with its figure's centre aimed into the hall: the bearing off the line toward the audience, degrees,
	 * negative toward the centre line on either side of the stage, and the elevation.
	 */
	FLaserState Aimed(const FLaserProjector& Projector, double Bearing, double Elevation, FLaserState Look);
}

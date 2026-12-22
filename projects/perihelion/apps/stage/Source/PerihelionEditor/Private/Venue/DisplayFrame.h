#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"

namespace Perihelion::VenueModels
{
	/**
	 * The display frame of a face of a width and a height, centred on the face, its shell behind it: a rounded shell,
	 * edge tubes, a rib grid on its back and plates where the ribs cross. The venue's screens and the booth's fascia
	 * are each set in one.
	 */
	FPlanModel DisplayFrame(double Width, double Height);
}

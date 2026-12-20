#pragma once

#include "CoreMinimal.h"

#include "Programmer.h"
#include "ShowFrame.h"

namespace Perihelion::StandInShow
{
	/**
	 * The frame the stage shows until the show model lands: the moment, the beat and the solo view's isolation, every light at rest. The show model replaces it with its own function of the same
	 * shape, which plays the built-in show at a moment beneath what a controller programmed (`FProgrammer`).
	 */
	FShowFrame FrameAt(double Seconds, bool bIsIsolated, const FProgrammer& Programmer);
}

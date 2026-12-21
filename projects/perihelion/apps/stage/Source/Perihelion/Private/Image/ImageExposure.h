#pragma once

#include "CoreMinimal.h"

#include "Views.h"

/**
 * The exposure each View's camera holds, as an operator sets a manual exposure for an arena show and leaves it: the one
 * camera of `ViewCamera` (f/2.8 and a 180-degree shutter at 60 frames a second, 1/120 s) at a sensitivity per View. Its
 * EV100 (ISO 100's exposure value) follows from the three as a light meter's, log2(N²/t) less log2(ISO/100), and a
 * source of 1.2 × 2^EV100 nits sits at the tone curve's white. The LED wall shows a full white at 600 nits
 * (`WallLevelIndoors`), and a moving head's narrow shaft is at about 8 nits side-on and at hundreds toward its lens
 * (`StageHaze`).
 */
namespace Perihelion::ImageExposure
{
	/**
	 * The sensitivity a View's camera is set to, ISO.
	 */
	double Iso(EPerihelionView View);

	/**
	 * The exposure value a View is held at: the camera's aperture and shutter (`ViewCamera`) at the View's sensitivity.
	 */
	double Ev100(EPerihelionView View);

	/**
	 * The image's manual exposure bias for an exposure value: stops from the engine's EV100 0, with no physical camera,
	 * so a View's lens changes its depth of field and not the image's brightness.
	 */
	inline float Bias(const double Ev100)
	{
		return static_cast<float>(-Ev100);
	}
}

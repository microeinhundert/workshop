#pragma once

#include "CoreMinimal.h"

#include "Views.h"

/**
 * The exposure each View's camera holds, as an operator sets a manual exposure for an arena show and leaves it: EV100
 * (ISO 100's exposure value), so a source of 1.2 × 2^EV100 nits sits at the tone curve's white. The LED wall shows a
 * full white at 175 nits (`WallLevelIndoors`), and the moving heads' shafts are tens of nits side-on and hundreds
 * toward their lenses.
 */
namespace Perihelion::ImageExposure
{
	/**
	 * The exposure value a View is held at.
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

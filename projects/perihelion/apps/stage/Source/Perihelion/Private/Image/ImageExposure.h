#pragma once

#include "CoreMinimal.h"

#include "Views.h"

/**
 * The exposure every View's camera holds, as an operator sets a manual exposure for an arena show and leaves it: the
 * one camera of `ViewCamera` (f/2.8 and a 180-degree shutter at 60 frames a second, 1/120 s) at one sensitivity. Its
 * EV100 (ISO 100's exposure value) follows from the three as a light meter's, and a source of 1.2 × 2^EV100 nits sits
 * at the tone curve's white. The LED wall shows a full white at 600 nits (`WallLevelIndoors`), and a moving head's
 * narrow shaft is at about 8 nits side-on and at hundreds toward its lens (`StageHaze`).
 */
namespace Perihelion::ImageExposure
{
	/**
	 * The sensitivity, ISO, where a concert's broadcast camera works: 75 nits at white, so one flagship head's narrow
	 * shaft reads at a tenth of white side-on and burns toward its lens, and the wall's full white at its show level
	 * (600 nits) sits three stops over white on the tone curve's shoulder, where only the brightest parts of its
	 * picture lie.
	 */
	inline constexpr double Iso = 1500.0;

	/**
	 * The exposure value: log2(N²/t) less log2(ISO/100).
	 */
	inline const double Ev100 = FMath::Log2(FMath::Square(ViewCamera::Aperture) / ViewCamera::ShutterSeconds) - FMath::Log2(Iso / 100.0);

	/**
	 * The image's manual exposure bias for an exposure value: stops from the engine's EV100 0, with no physical camera,
	 * so a View's lens changes its depth of field and not the image's brightness.
	 */
	inline float Bias(const double ExposureValue)
	{
		return static_cast<float>(-ExposureValue);
	}
}

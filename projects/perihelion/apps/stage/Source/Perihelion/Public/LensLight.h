#pragma once

#include "CoreMinimal.h"

/**
 * The light a fixture's front lens shows, as the lens glass material (`EFinish::LensGlass`) reads it from the instance's custom data, which the fixture's lighting writes each frame it changes.
 * An instance that writes nothing (all zero) shows a dark lens that still refracts and reflects the room.
 */
namespace Perihelion::LensLight
{
	/**
	 * The first of three custom floats: the lens's luminance seen along its beam, in nits (cd/m²), as linear Rec. 709 RGB, the colour times the level. A lens of area A that shows an intensity I
	 * has a luminance of I / A: 200,000 cd through a 0.056 m² lens is about 3.6 million nits.
	 */
	inline constexpr int32 LuminanceIndex = 0;

	/** The fourth custom float: the cosine of the beam's half-angle, the zoom, at which the lens has fallen to half its luminance as the viewer leaves the beam; 0 where the lighting has not written it, which the material reads as a 10 degree beam. */
	inline constexpr int32 BeamCosineIndex = 3;

	/** The custom floats the lens reads. */
	inline constexpr int32 CustomDataCount = 4;

	/** The luminance of a lens of an area (square metres) that shows an intensity (candela) of a linear colour whose largest channel is 1. */
	inline FLinearColor Luminance(const FLinearColor& Colour, const double Candela, const double LensArea)
	{
		return Colour * static_cast<float>(Candela / FMath::Max(LensArea, UE_DOUBLE_SMALL_NUMBER));
	}
}

#pragma once

#include "ScreenContent.h"

#include "Screens/ScreenDrawing.h"

/**
 * An SVG on the screens at one moment of the show, as the shaders draw it.
 */
namespace Perihelion::ScreenDrawingMoment
{
	/**
	 * Gives a layer of the generator `Drawing` its SVG and how it shows it.
	 */
	void Take(FScreenLayerDrawing& Drawn, const FScreenLayer& Layer);
}

#pragma once

#include "ScreenContent.h"

#include "Screens/ScreenDrawing.h"

/**
 * The screens' content at one moment of the show, as the shaders draw it.
 */
namespace Perihelion::ScreenMoment
{
	/**
	 * A layer at a beat.
	 */
	FScreenLayerDrawing LayerAt(const FScreenLayer& Layer, double Beat);
}

#pragma once

#include "ScreenContent.h"

#include "Screens/ScreenText.h"

/**
 * The screens' content at one moment of the show, as the shaders draw it.
 */
namespace Perihelion::ScreenMoment
{
	/**
	 * A layer at a beat.
	 */
	ScreenText::FStageScreenLayer LayerAt(const FScreenLayer& Layer, double Beat);
}

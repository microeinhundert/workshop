#pragma once

#include "Templates/ValueOrError.h"

#include "Svg/SvgDrawing.h"
#include "Svg/SvgRefusal.h"

namespace Perihelion::SvgBuild
{
	/**
	 * Makes what is drawn of what an SVG's text says: every curve cut into straight segments finer than an LED at the
	 * largest size a layer has, and those sorted into a grid. Refuses a drawing that would cost a texel more than the
	 * limits, naming the element that brings it over.
	 */
	TValueOrError<FSvgDrawing, FSvgRefusal> DrawingOf(const FSvgPicture& Picture);
}

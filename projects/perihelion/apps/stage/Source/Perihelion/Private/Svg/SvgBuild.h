#pragma once

#include "Templates/ValueOrError.h"

#include "Svg/SvgDrawing.h"
#include "Svg/SvgRefusal.h"
#include "Svg/SvgWork.h"

namespace Perihelion::SvgBuild
{
	/**
	 * Makes what is drawn of what an SVG's text says: every curve cut into straight segments
	 * finer than an LED at the largest size a layer has, and those sorted into a grid. Refuses a
	 * drawing that would cost a texel more than the limits, naming the element that brings it
	 * over. It counts what it takes, and stops with some refusal soon after the work is given up.
	 */
	TValueOrError<FSvgDrawing, FSvgRefusal> DrawingOf(const FSvgPicture& Picture, FSvgWork& Work);

	/**
	 * The same for somebody who waits for it whatever it takes.
	 */
	TValueOrError<FSvgDrawing, FSvgRefusal> DrawingOf(const FSvgPicture& Picture);
}

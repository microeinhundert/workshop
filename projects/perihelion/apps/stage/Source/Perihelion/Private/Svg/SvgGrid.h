#pragma once

#include "Svg/SvgDrawing.h"
#include "Svg/SvgPart.h"
#include "Svg/SvgWork.h"

namespace Perihelion::SvgGrid
{
	/**
	 * How far from a point a layer may draw the edge of a surface as a line, in the drawing's space: what a layer asks
	 * for beyond it is drawn no wider.
	 */
	inline constexpr double Reach = 0.04;

	/**
	 * Sorts a drawing's segments into the cells of a grid over its view box, as fine a grid as it takes for no cell to
	 * hold more than the limits. The pieces are those of all parts, one part after the other, as `Drawing.Segments` has
	 * them. Gives the part that brings a cell of even the finest grid over the limits, or at which the drawing's work
	 * is spent, where one does.
	 */
	TOptional<int32> Fill(FSvgDrawing& Drawing, TConstArrayView<FSvgPart> Parts, FSvgWork& Work);
}

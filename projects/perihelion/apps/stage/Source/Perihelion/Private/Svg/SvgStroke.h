#pragma once

#include "Svg/SvgLine.h"
#include "Svg/SvgPart.h"

namespace Perihelion::SvgStroke
{
	/**
	 * How a line ends, as the shaders number it: one of `StageDrawingJoint…`.
	 */
	int32 JointOf(ESvgCap Cap);

	/**
	 * The pieces of the line a pen draws along paths, cut at every dash and with what each needs to end or to join the
	 * next as the pen says. Unset where more than `Most` pieces would come of it, or it takes more than is left to the
	 * drawing's paths.
	 */
	TOptional<TArray<FSvgPiece>> PiecesOf(TConstArrayView<FSvgLine> Lines, const FSvgMatrix& Matrix, const FSvgPen& Given, int32 Most, FSvgLineBudget& Left);
}

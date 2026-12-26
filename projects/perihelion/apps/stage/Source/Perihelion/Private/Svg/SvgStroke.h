#pragma once

#include "Svg/SvgLine.h"
#include "Svg/SvgPart.h"

namespace Perihelion::SvgStroke
{
	/**
	 * The pieces of the line a pen draws along paths, cut at every dash and with what each needs to end or to join the
	 * next as the pen says. Empty where more than `Most` pieces would come of it.
	 */
	TOptional<TArray<FSvgPiece>> PiecesOf(TConstArrayView<FSvgLine> Lines, const FSvgMatrix& Matrix, const FSvgPen& Given, int32 Most);
}

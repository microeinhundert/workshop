#pragma once

#include "Svg/SvgLine.h"
#include "Svg/SvgPart.h"

namespace Perihelion::SvgFill
{
	/**
	 * The edges of the surface that paths enclose, each path closed. Where edges cross they are cut, so each piece has
	 * the surface on one side of it, on both or on neither, and says which: those with the surface on one side alone
	 * are what an eye sees as its edge. Empty where more than `Most` pieces would come of it, or it takes more than is
	 * left to the drawing's paths.
	 */
	TOptional<TArray<FSvgPiece>> PiecesOf(TConstArrayView<FSvgLine> Lines, const FSvgMatrix& Matrix, bool bIsEvenOdd, int32 Most, FSvgLineBudget& Left);
}

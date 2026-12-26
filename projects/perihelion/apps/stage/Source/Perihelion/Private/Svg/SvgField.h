#pragma once

#include "Svg/SvgDrawing.h"
#include "Svg/SvgPart.h"

namespace Perihelion::SvgField
{
	/**
	 * Works out the field a drawing's glow is read from: how far its nearest edge is from every texel over and round
	 * the view box, and which part that is. A glow is wide and soft, so a coarse field serves it at every size.
	 */
	void Fill(FSvgDrawing& Drawing, TConstArrayView<FSvgPart> Parts);
}

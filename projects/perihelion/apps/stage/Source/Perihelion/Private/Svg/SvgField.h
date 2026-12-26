#pragma once

#include "Svg/SvgDrawing.h"
#include "Svg/SvgPart.h"

namespace Perihelion::SvgField
{
	/**
	 * Works out the field a drawing's wide glow is read from: which parts light every texel over and round the view
	 * box, and how strongly. Each bit of a line or an edge gives its share, so the light is even wherever lines meet or
	 * run side by side. A glow is wide and soft, so a coarse field serves it at every size.
	 */
	void Fill(FSvgDrawing& Drawing, TConstArrayView<FSvgPart> Parts);
}

#pragma once

#include "Svg/SvgDrawing.h"
#include "Svg/SvgPart.h"
#include "Svg/SvgWork.h"

namespace Perihelion::SvgField
{
	/**
	 * Works out the field a drawing's wide glow is read from: which parts light every texel over and
	 * round the view box, and how strongly. Each bit of a line or an edge gives its share, so the light
	 * is even wherever lines meet or run side by side. A glow is wide and soft, so a coarse field
	 * serves it at every size. Gives the part at which the drawing's work is spent, where one does.
	 *
	 * Not a field of true distance: it knows only the nearest edge, so a dark edge takes the light of a bright one
	 * behind it, and the glow of two letters meets in a dark stripe.
	 */
	TOptional<int32> Fill(FSvgDrawing& Drawing, TConstArrayView<FSvgPart> Parts, FSvgWork& Work);
}

#pragma once

#include "Templates/ValueOrError.h"

#include "Svg/SvgPicture.h"
#include "Svg/SvgRefusal.h"

namespace Perihelion::SvgReader
{
	/**
	 * What the text of an SVG says. Taken is the part of SVG that logos and line art are made of: groups, paths and the
	 * plain shapes, transforms, fills and lines with everything the standard gives them, both gradients, opacity, and
	 * colours by attributes, `style` or simple rules. What no drawing on the panels can show, or shows otherwise than
	 * an SVG means it, is refused with its element, its `id`, its line and what to do instead; nothing is left out in
	 * silence but what no viewer paints, such as titles, comments and an editor's own notes.
	 */
	TValueOrError<FSvgPicture, FSvgRefusal> PictureOf(FStringView Text);
}

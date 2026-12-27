#pragma once

#include "Svg/SvgPicture.h"

namespace Perihelion::SvgColorText
{
	/**
	 * The colour a text names as CSS does: by a name, as `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`, or as `rgb()`,
	 * `rgba()`, `hsl()` or `hsla()` with commas or without. Unset for any other text.
	 */
	TOptional<FSvgColor> ColorOf(FStringView Text);
}

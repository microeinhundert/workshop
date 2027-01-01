#pragma once

#include "Clips/PreparedUnits.h"
#include "PerihelionPixelLine.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * What some entries set on the tubes of the pixel lines, one after the other, made ready once.
	 */
	class FPreparedPixelTubes : public TPreparedUnits<FPerihelionPixelLineParameters, PixelTubeCount>
	{
	public:
		/**
		 * What these entries set, each naming a stretch of a line or of all of them.
		 */
		explicit FPreparedPixelTubes(TConstArrayView<FPerihelionPixelLine> Entries);
	};
}

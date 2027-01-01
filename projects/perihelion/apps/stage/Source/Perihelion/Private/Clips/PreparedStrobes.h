#pragma once

#include "Clips/PreparedUnits.h"
#include "PerihelionStrobe.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * What some entries set on the strobes under the roof, one after the other, made ready once.
	 */
	class FPreparedStrobes : public TPreparedUnits<FPerihelionStrobeParameters, StrobeCount>
	{
	public:
		/**
		 * What these entries set, each naming strobes of the field.
		 */
		explicit FPreparedStrobes(TConstArrayView<FPerihelionStrobe> Entries);
	};
}

#pragma once

#include "Clips/PreparedUnits.h"
#include "PerihelionTruss.h"
#include "RigLayout.h"

namespace Perihelion
{
	/**
	 * What some entries set on the trusses, one after the other, made ready
	 * once: the rails first and then the flown battens (`RigLayout::MovingCarriers`).
	 */
	class FPreparedTrusses : public TPreparedUnits<FPerihelionTrussParameters, MovingCarrierCount>
	{
	public:
		/**
		 * What these entries set, those of the rails and those of the flown battens, each naming one of the rig.
		 */
		FPreparedTrusses(TConstArrayView<FPerihelionTruss> Rails, TConstArrayView<FPerihelionTruss> Flown);

	private:
		/**
		 * Takes the entries of one of the two kinds, whose first truss has a place among all.
		 */
		void Take(TConstArrayView<FPerihelionTruss> Entries, int32 First);
	};
}

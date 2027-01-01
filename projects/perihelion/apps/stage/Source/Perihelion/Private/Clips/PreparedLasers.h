#pragma once

#include "Clips/PreparedUnits.h"
#include "PerihelionLaser.h"
#include "ShowFrame.h"
#include "Stage/HeldLaser.h"

namespace Perihelion
{
	/**
	 * What some entries set on the laser projectors, one after the other, made ready once.
	 */
	class FPreparedLasers : public TPreparedUnits<FHeldLaser, LaserProjectorCount>
	{
	public:
		/**
		 * What these entries set, each naming projectors of the rig and picking one at least.
		 */
		explicit FPreparedLasers(TConstArrayView<FPerihelionLaser> Entries);
	};
}

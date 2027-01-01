#include "Clips/PreparedTrusses.h"

#include "Stage/Mirrors.h"

namespace Perihelion
{
	FPreparedTrusses::FPreparedTrusses(const TConstArrayView<FPerihelionTruss> Rails, const TConstArrayView<FPerihelionTruss> Flown)
	{
		Take(Rails, 0);
		Take(Flown, RailCount);
	}

	void FPreparedTrusses::Take(const TConstArrayView<FPerihelionTruss> Entries, const int32 First)
	{
		for (const FPerihelionTruss& Entry : Entries)
		{
			for (FPerihelionTrussParameters* const Truss : TakeTogether({First + Entry.Index}))
			{
				Mirrors::Hold(*Truss, Entry.Parameters);
			}
		}
	}
}

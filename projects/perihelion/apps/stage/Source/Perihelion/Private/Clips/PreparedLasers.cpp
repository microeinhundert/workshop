#include "Clips/PreparedLasers.h"

#include "Stage/NamedPlaces.h"
#include "Stage/Selections.h"

namespace Perihelion
{
	FPreparedLasers::FPreparedLasers(const TConstArrayView<FPerihelionLaser> Entries)
	{
		for (const FPerihelionLaser& Entry : Entries)
		{
			TArray<FSelectedPlace> Picked = Selections::Of(NamedPlaces::ProjectorsOf(Entry), Entry.Selection);
			TakeApart(Picked);
			FHeldLaser::Hold(Written(), Entry.Parameters, Entry.Selection, Picked);
		}
	}
}

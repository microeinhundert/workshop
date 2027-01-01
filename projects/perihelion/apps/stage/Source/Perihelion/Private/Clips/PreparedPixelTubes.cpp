#include "Clips/PreparedPixelTubes.h"

#include "Stage/Mirrors.h"
#include "Stage/NamedPlaces.h"

namespace Perihelion
{
	FPreparedPixelTubes::FPreparedPixelTubes(const TConstArrayView<FPerihelionPixelLine> Entries)
	{
		for (const FPerihelionPixelLine& Entry : Entries)
		{
			for (FPerihelionPixelLineParameters* const Tubes : TakeTogether(NamedPlaces::TubesOf(Entry)))
			{
				Mirrors::Hold(*Tubes, Entry.Parameters);
			}
		}
	}
}

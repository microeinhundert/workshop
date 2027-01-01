#include "Clips/PreparedStrobes.h"

#include "Stage/Mirrors.h"
#include "Stage/NamedPlaces.h"

namespace Perihelion
{
	FPreparedStrobes::FPreparedStrobes(const TConstArrayView<FPerihelionStrobe> Entries)
	{
		for (const FPerihelionStrobe& Entry : Entries)
		{
			for (FPerihelionStrobeParameters* const Strobes : TakeTogether(NamedPlaces::StrobesOf(Entry)))
			{
				Mirrors::Hold(*Strobes, Entry.Parameters);
			}
		}
	}
}

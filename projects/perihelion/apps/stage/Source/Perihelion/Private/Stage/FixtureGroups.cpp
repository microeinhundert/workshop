#include "PerihelionFixtures.h"

namespace Perihelion::FixtureGroups
{
	int32 FirstId(const EPerihelionFixtureGroup Group)
	{
		int32 Id = 0;

		for (int32 Earlier = 0; Earlier < static_cast<int32>(Group); ++Earlier)
		{
			Id += Sizes[Earlier];
		}

		return Id;
	}
}

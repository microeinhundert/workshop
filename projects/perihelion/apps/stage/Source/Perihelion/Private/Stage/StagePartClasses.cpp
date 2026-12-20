#include "Stage/StagePartClasses.h"

#include "UObject/UObjectHash.h"

#include "StagePart.h"

namespace Perihelion::StagePartClasses
{
	TArray<UClass*> Select(const TConstArrayView<UClass*> Candidates)
	{
		TArray<UClass*> Selected;

		for (UClass* const Candidate : Candidates)
		{
			if (Candidate->IsNative() && !Candidate->HasAnyClassFlags(CLASS_Abstract | CLASS_Deprecated | CLASS_NewerVersionExists))
			{
				Selected.Add(Candidate);
			}
		}

		Selected.Sort([](const UClass& Left, const UClass& Right) {
			return Left.GetName() < Right.GetName();
		});

		return Selected;
	}

	TArray<UClass*> Discover()
	{
		TArray<UClass*> Derived;
		GetDerivedClasses(UPerihelionStagePart::StaticClass(), Derived);

		return Select(Derived);
	}
}

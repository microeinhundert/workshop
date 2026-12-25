#include "Crowd/CrowdLens.h"

#include "Containers/StaticArray.h"

namespace Perihelion::CrowdLens
{
	int32 Select(const FLens& Lens, const TConstArrayView<CrowdLayout::FPerson> People, const TArrayView<int32> Selected)
	{
		check(Selected.Num() > 0 && Selected.Num() <= MaximumPeople);

		const double ConeCosine = FMath::Cos(FMath::DegreesToRadians(FMath::Min(Lens.HalfFieldOfView + ViewMargin, 179.0)));
		const double BesideCosine = FMath::Min(ConeCosine, FMath::Cos(FMath::DegreesToRadians(BesideAngle)));
		TStaticArray<double, MaximumPeople> Distances;
		int32 Count = 0;

		for (int32 Index = 0; Index < People.Num(); ++Index)
		{
			// The nearest point of a person to the lens: on the line from their feet to the top of their head.
			const CrowdLayout::FPerson& Person = People[Index];
			const FVector Nearest(Person.Position.X, FMath::Clamp(Lens.Position.Y, Person.Position.Y, Person.Position.Y + Person.Height), Person.Position.Z);
			const FVector Toward = Nearest - Lens.Position;
			const double Distance = Toward.Size();

			if (Distance > Reach || (Distance > UE_KINDA_SMALL_NUMBER && FVector::DotProduct(Toward / Distance, Lens.Forward) < (Distance < BesideReach ? BesideCosine : ConeCosine)))
			{
				continue;
			}

			if (Count == Selected.Num() && Distance >= Distances[Count - 1])
			{
				continue;
			}

			// Keeps the nearest, in order: the farthest falls off the end when the list is full.
			int32 Slot = FMath::Min(Count, Selected.Num() - 1);

			for (; Slot > 0 && Distances[Slot - 1] > Distance; --Slot)
			{
				Distances[Slot] = Distances[Slot - 1];
				Selected[Slot] = Selected[Slot - 1];
			}

			Distances[Slot] = Distance;
			Selected[Slot] = Index;
			Count = FMath::Min(Count + 1, Selected.Num());
		}

		return Count;
	}
}

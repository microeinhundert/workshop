#include "Crowd/CrowdStanding.h"

#include "Crowd/CrowdMotion.h"
#include "PerihelionCrowd.h"
#include "StageSpace.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The seed the crowd is laid from.
		 */
		constexpr int32 CrowdSeed = 2026;

		/**
		 * The turn, degrees about Unreal's up axis, that faces a body of the cast (which looks along its mesh's +y)
		 * along the stage plan's -z, toward the stage.
		 */
		constexpr double FacingStageYaw = -90.0;
	}

	FStandingCrowd FStandingCrowd::Laid(const UPerihelionCrowd& Crowd)
	{
		TArray<double> Heights;

		for (const FPerihelionCrowdBody& Body : Crowd.Bodies)
		{
			Heights.Add(Body.TypicalHeightMetres);
		}

		FStandingCrowd Standing{.People = CrowdLayout::Lay(CrowdSeed, Heights)};
		Standing.People.Append(CrowdLayout::Crew(CrowdSeed, Heights));
		Standing.Tracks = CrowdMotion::TracksOf(Standing.People);

		return Standing;
	}

	FStandingCrowd FStandingCrowd::Of(const UPerihelionCrowd& Crowd)
	{
		FStandingCrowd Standing = Laid(Crowd);

		// The crew after the audience stay where the layout has them, at their desks.
		for (int32 Index = 0; Index < FMath::Min(Crowd.Places.Num(), Standing.People.Num()); ++Index)
		{
			const FPerihelionCrowdPlace& Place = Crowd.Places[Index];
			CrowdLayout::FPerson& Person = Standing.People[Index];
			Person.Position = FVector(Place.X, CrowdLayout::FloorHeight(Place.Z), Place.Z);
			Person.Facing = Place.Facing;
			Person.Height = Place.Height;
			Person.Build = Place.Build;
			Standing.Tracks[Index] = Place.Track;
		}

		return Standing;
	}

	FTransform FStandingCrowd::Placement(const CrowdLayout::FPerson& Person, const UPerihelionCrowd& Crowd)
	{
		const double Scale = Person.Height / Crowd.Bodies[Person.Body].HeightMetres;
		const FRotator Turn(0.0, FacingStageYaw - Person.Facing, 0.0);

		return FTransform(Turn, StageSpace::Position(Person.Position), FVector(Person.Build * Scale, (0.5 + 0.5 * Person.Build) * Scale, Scale));
	}
}

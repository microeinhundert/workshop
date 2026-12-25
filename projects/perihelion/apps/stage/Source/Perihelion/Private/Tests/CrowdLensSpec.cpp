#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdLens.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Which people a lens in the crowd has drawn in full: those near it and in its view, nearest first.
 */
BEGIN_DEFINE_SPEC(FCrowdLensSpec, "Perihelion.CrowdLens", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A person standing at a point of the floor.
 */
static Perihelion::CrowdLayout::FPerson At(const double X, const double Z)
{
	Perihelion::CrowdLayout::FPerson Person;
	Person.Position = FVector(X, 0.0, Z);

	return Person;
}

END_DEFINE_SPEC(FCrowdLensSpec)

void FCrowdLensSpec::Define()
{
	using namespace Perihelion::CrowdLayout;
	using namespace Perihelion::CrowdLens;

	Describe(TEXT("A lens in the crowd"), [this]() {
		It(TEXT("selects the people near it and in view, nearest first"), [this]() {
			const FLens Lens{.Position = FVector(0.0, 1.67, 27.0), .Forward = FVector(0.0, 0.0, -1.0), .HalfFieldOfView = 40.0};
			const TArray<FPerson> People = {At(0.0, 25.0), At(0.5, 26.0), At(0.0, 29.0), At(0.0, 20.0), At(3.5, 26.6)};
			TArray<int32> Selected;
			Selected.SetNumZeroed(MaximumPeople);
			const int32 Count = Select(Lens, People, Selected);
			TestEqual(TEXT("People selected"), Count, 2);
			TestEqual(TEXT("The nearest"), Selected[0], 1);
			TestEqual(TEXT("The next"), Selected[1], 0);
		});

		It(TEXT("selects people just outside the view's edge, so a turning camera meets them drawn in full"), [this]() {
			const FLens Lens{.Position = FVector(0.0, 1.67, 27.0), .Forward = FVector(0.0, 0.0, -1.0), .HalfFieldOfView = 40.0};
			const double Edge = FMath::DegreesToRadians(40.0 + 0.5 * ViewMargin);
			const TArray<FPerson> People = {At(2.0 * FMath::Sin(Edge), 27.0 - 2.0 * FMath::Cos(Edge))};
			TArray<int32> Selected;
			Selected.SetNumZeroed(MaximumPeople);
			TestEqual(TEXT("People selected"), Select(Lens, People, Selected), 1);
		});

		// Their raised arm reaches into the picture while they stand beside it.
		It(TEXT("selects people within an arm's reach beside the lens, far outside the view"), [this]() {
			const FLens Lens{.Position = FVector(0.0, 1.67, 27.0), .Forward = FVector(0.0, 0.0, -1.0), .HalfFieldOfView = 40.0};
			const TArray<FPerson> People = {At(-1.0, 26.8), At(1.1, 27.0), At(0.0, 28.0), At(2.5, 27.0)};
			TArray<int32> Selected;
			Selected.SetNumZeroed(MaximumPeople);
			TestEqual(TEXT("People selected"), Select(Lens, People, Selected), 2);
			TestEqual(TEXT("The nearest"), Selected[0], 0);
			TestEqual(TEXT("The next"), Selected[1], 1);
		});

		It(TEXT("selects no more people than it has room for"), [this]() {
			const FLens Lens{.Position = FVector(0.0, 1.67, 7.0), .Forward = FVector(0.0, 0.0, 1.0), .HalfFieldOfView = 60.0};
			TArray<FPerson> People;

			for (int32 Row = 0; Row < 10; ++Row)
			{
				for (int32 Column = -10; Column <= 10; ++Column)
				{
					People.Add(At(Column * 0.45, 7.3 + Row * 0.45));
				}
			}

			TArray<int32> Selected;
			Selected.SetNumZeroed(MaximumPeople);
			TestEqual(TEXT("People selected"), Select(Lens, People, Selected), MaximumPeople);
		});

		It(TEXT("selects nobody from a lens high above the floor"), [this]() {
			const FLens Lens{.Position = FVector(13.0, 12.0, 42.0), .Forward = FVector(-0.3, -0.2, -0.93).GetSafeNormal(), .HalfFieldOfView = 40.0};
			const TArray<FPerson> People = {At(12.0, 40.0), At(13.0, 41.0)};
			TArray<int32> Selected;
			Selected.SetNumZeroed(MaximumPeople);
			TestEqual(TEXT("People selected"), Select(Lens, People, Selected), 0);
		});
	});
}

#endif

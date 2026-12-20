#include "Misc/AutomationTest.h"

#include "Kernel/GeneratorStep.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FGeneratorStepSpec, "Perihelion.GeneratorStep", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A step that writes nothing, for plans that are never run. */
static TValueOrError<void, FString> Nothing(Perihelion::FGeneratorContext&)
{
	return MakeValue();
}

/** Steps registered out of order, two of them on one order. */
TArray<Perihelion::FGeneratorStep> Steps() const
{
	return {{.Name = TEXT("Map"), .Order = 900, .Run = &Nothing}, {.Name = TEXT("Meshes"), .Order = 300, .Run = &Nothing}, {.Name = TEXT("Materials"), .Order = 200, .Run = &Nothing}, {.Name = TEXT("Lasers"), .Order = 300, .Run = &Nothing}};
}

/** The names of a plan's steps in its order, or the plan's failure. */
FString Names(const TValueOrError<TArray<Perihelion::FGeneratorStep>, FString>& Plan) const
{
	if (Plan.HasError())
	{
		return Plan.GetError();
	}

	return FString::JoinBy(Plan.GetValue(), TEXT(","), [](const Perihelion::FGeneratorStep& Step) {
		return Step.Name;
	});
}

END_DEFINE_SPEC(FGeneratorStepSpec)

void FGeneratorStepSpec::Define()
{
	using Perihelion::GeneratorSteps::Plan;

	Describe(TEXT("Plan"), [this]() {
		It(TEXT("orders every step by its order, and steps of one order by name"), [this]() {
			TestEqual(TEXT("Plan"), Names(Plan(Steps(), {})), TEXT("Materials,Lasers,Meshes,Map"));
		});

		It(TEXT("keeps only the steps named, in their order, whatever the names' case"), [this]() {
			const TArray<FString> Only = {TEXT("map"), TEXT("Materials")};

			TestEqual(TEXT("Plan"), Names(Plan(Steps(), Only)), TEXT("Materials,Map"));
		});

		It(TEXT("fails for a name no step has, listing the steps"), [this]() {
			const TArray<FString> Only = {TEXT("Textures")};
			const TValueOrError<TArray<Perihelion::FGeneratorStep>, FString> Planned = Plan(Steps(), Only);

			TestTrue(TEXT("Fails"), Planned.HasError());
			TestTrue(TEXT("Lists the steps"), Planned.HasError() && Planned.GetError().Contains(TEXT("Map, Meshes, Materials, Lasers")));
		});

		It(TEXT("fails for two steps of one name"), [this]() {
			TArray<Perihelion::FGeneratorStep> Twice = Steps();
			Twice.Add({.Name = TEXT("meshes"), .Order = 400, .Run = &Nothing});

			TestTrue(TEXT("Fails"), Plan(Twice, {}).HasError());
		});
	});

	Describe(TEXT("Registered"), [this]() {
		It(TEXT("runs the show's parameter collection before the stage map that reads it"), [this]() {
			const FString Planned = Names(Plan(Perihelion::GeneratorSteps::Registered(), {}));
			const int32 ShowCollection = Planned.Find(TEXT("ShowCollection"));
			const int32 StageMap = Planned.Find(TEXT("StageMap"));

			TestTrue(FString::Printf(TEXT("%s holds ShowCollection, then StageMap"), *Planned), ShowCollection != INDEX_NONE && StageMap != INDEX_NONE && ShowCollection < StageMap);
		});

		It(TEXT("writes every material before the meshes that name them, and every mesh before the map that places it"), [this]() {
			const FString Planned = Names(Plan(Perihelion::GeneratorSteps::Registered(), {}));
			const auto Place = [&Planned](const TCHAR* Step) {
				return Planned.Find(FString::Printf(TEXT("%s,"), Step));
			};
			const int32 LastMaterials = FMath::Max3(Place(TEXT("FinishMaterials")), Place(TEXT("ScreenMaterials")), Place(TEXT("SurfaceMaterials")));
			const int32 FirstMeshes = FMath::Min(Place(TEXT("Props")), Place(TEXT("Venue")));
			const int32 LastMeshes = FMath::Max(Place(TEXT("Props")), Place(TEXT("Venue")));

			TestTrue(FString::Printf(TEXT("%s holds the materials, then the meshes"), *Planned), FirstMeshes != INDEX_NONE && LastMaterials < FirstMeshes);
			TestTrue(FString::Printf(TEXT("%s holds the meshes, then StageMap"), *Planned), LastMeshes < Planned.Find(TEXT("StageMap")));
		});
	});
}

#endif

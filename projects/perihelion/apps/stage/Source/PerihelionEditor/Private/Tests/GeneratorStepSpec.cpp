#include "Misc/AutomationTest.h"

#include "Kernel/GeneratorStep.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FGeneratorStepSpec, "Perihelion.GeneratorStep", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A step that writes nothing, for plans that are never run.
 */
static TValueOrError<void, FString> Nothing(Perihelion::FGeneratorContext& /*Context*/)
{
	return MakeValue();
}

/**
 * Steps registered out of order, two of them on one order.
 */
static TArray<Perihelion::FGeneratorStep> Steps()
{
	return {{.Name = TEXT("Map"), .Order = 900, .Run = &Nothing}, {.Name = TEXT("Meshes"), .Order = 300, .Run = &Nothing}, {.Name = TEXT("Materials"), .Order = 200, .Run = &Nothing}, {.Name = TEXT("Lasers"), .Order = 300, .Run = &Nothing}};
}

/**
 * The steps above with what each reads: the map the meshes, the meshes the
 * materials and the materials the textures, which come last in registration order.
 */
static TArray<Perihelion::FGeneratorStep> Needing()
{
	TArray<Perihelion::FGeneratorStep> Needing = Steps();
	Needing[0].Needs = {TEXT("Meshes")};
	Needing[1].Needs = {TEXT("materials")};
	Needing.Add({.Name = TEXT("Textures"), .Order = 150, .Run = &Nothing});
	Needing[2].Needs = {TEXT("Textures")};

	return Needing;
}

/**
 * The names of a plan's steps in its order, or the plan's failure.
 */
static FString Names(const TValueOrError<TArray<Perihelion::FGeneratorStep>, FString>& Plan)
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

		It(TEXT("takes every step a named step needs, directly or through another, before it"), [this]() {
			const TArray<FString> Only = {TEXT("map")};

			TestEqual(TEXT("Plan"), Names(Plan(Needing(), Only)), TEXT("Textures,Materials,Meshes,Map"));
		});

		It(TEXT("runs a step after the steps it needs, whatever their order"), [this]() {
			TArray<Perihelion::FGeneratorStep> Late = Needing();
			Late.Add({.Name = TEXT("Collection"), .Order = 950, .Run = &Nothing});
			Late[0].Needs.Add(TEXT("collection"));

			TestEqual(TEXT("Plan"), Names(Plan(Late, {})), TEXT("Textures,Materials,Lasers,Meshes,Collection,Map"));
		});

		It(TEXT("fails, naming both, for a step that needs a step no step is named"), [this]() {
			TArray<Perihelion::FGeneratorStep> Unknown = Needing();
			Unknown[1].Needs.Add(TEXT("Shaders"));

			TestEqual(TEXT("Plan"), Names(Plan(Unknown, {})), TEXT("The step Meshes needs Shaders, which is no step's name; the steps are Map, Meshes, Materials, Lasers, Textures."));
		});

		It(TEXT("fails, naming them, for steps that need one another in a circle"), [this]() {
			TArray<Perihelion::FGeneratorStep> Circle = Needing();
			Circle[4].Needs.Add(TEXT("Meshes"));

			TestEqual(TEXT("Plan"), Names(Plan(Circle, {TEXT("Map")})), TEXT("The steps Materials, Meshes, Textures need one another in a circle."));
		});
	});

	Describe(TEXT("FGeneratorStepRegistrar"), [this]() {
		It(TEXT("registers the needs the macro spells after the order, and none where it spells none"), [this]() {
			const TConstArrayView<Perihelion::FGeneratorStep> Registered = Perihelion::GeneratorSteps::Registered();
			const Perihelion::FGeneratorStep* const Textures = Registered.FindByPredicate([](const Perihelion::FGeneratorStep& Step) {
				return Step.Name == TEXT("Textures");
			});
			const Perihelion::FGeneratorStep* const StageMap = Registered.FindByPredicate([](const Perihelion::FGeneratorStep& Step) {
				return Step.Name == TEXT("StageMap");
			});

			TestTrue(TEXT("Textures is registered with no needs"), Textures && Textures->Needs.IsEmpty());
			TestTrue(TEXT("StageMap is registered needing Props, by its name alone"), StageMap && StageMap->Needs.Contains(TEXT("Props")));
		});
	});

	Describe(TEXT("Registered"), [this]() {
		It(TEXT("runs the show's parameter collection before the stage map that reads it"), [this]() {
			const FString Planned = Names(Plan(Perihelion::GeneratorSteps::Registered(), {}));
			const int32 ShowCollection = Planned.Find(TEXT("ShowCollection"));
			const int32 StageMap = Planned.Find(TEXT("StageMap"));

			TestTrue(FString::Printf(TEXT("%s holds ShowCollection, then StageMap"), *Planned), ShowCollection != INDEX_NONE && StageMap != INDEX_NONE && ShowCollection < StageMap);
		});

		It(TEXT("plans every step, each after every step it needs"), [this]() {
			const TValueOrError<TArray<Perihelion::FGeneratorStep>, FString> Planned = Plan(Perihelion::GeneratorSteps::Registered(), {});

			if (!TestFalse(Planned.HasError() ? Planned.GetError() : FString(TEXT("Fails")), Planned.HasError()))
			{
				return;
			}

			TestEqual(TEXT("Every registered step is planned"), Planned.GetValue().Num(), Perihelion::GeneratorSteps::Registered().Num());

			for (int32 Index = 0; Index < Planned.GetValue().Num(); ++Index)
			{
				for (const FString& Need : Planned.GetValue()[Index].Needs)
				{
					const int32 Place = Planned.GetValue().IndexOfByPredicate([&Need](const Perihelion::FGeneratorStep& Step) {
						return Step.Name.Equals(Need, ESearchCase::IgnoreCase);
					});

					TestTrue(FString::Printf(TEXT("%s runs after %s, which it needs"), *Planned.GetValue()[Index].Name, *Need), Place != INDEX_NONE && Place < Index);
				}
			}
		});

		It(TEXT("plans, for the stage map alone, every step whose assets the stage's parts load, and not the crowd, which loads its own when the game starts"), [this]() {
			const TArray<FString> Only = {TEXT("StageMap")};
			const FString Planned = Names(Plan(Perihelion::GeneratorSteps::Registered(), Only));

			TestEqual(TEXT("Plan"), Planned,
				FString(TEXT("ShowCollection,FixtureOptics,ScreenAtlas,SmokeTargets,StageAir,StrobeFans,Textures,Confetti,EffectMaterials,Materials,StageHaze,EffectSystems,FixtureBeams,Hall,LaserBeams,Motes,Props,StageSmoke,StrobeGlow,Venue,StageMap")));
		});
	});
}

#endif

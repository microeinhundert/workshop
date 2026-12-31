#include "Misc/AutomationTest.h"

#include "Stage/ScreenPresets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The desk's screen presets by their names.
 */
BEGIN_DEFINE_SPEC(FScreenPresetsSpec, "Perihelion.ScreenPresets", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

/**
 * A preset of one layer under a name.
 */
static FPerihelionScreenPreset Named(const TCHAR* const Name, const TCHAR* const Layer)
{
	FPerihelionScreenPreset Preset;
	Preset.Name = Name;
	Preset.Layers.AddDefaulted_GetRef().Name = Layer;

	return Preset;
}

END_DEFINE_SPEC(FScreenPresetsSpec)

void FScreenPresetsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("finds a preset by its name however it is written, and keeps the place it was first stored at"), [this]() {
		FScreenPresets Presets;
		Presets.Store(Named(TEXT("Tide"), TEXT("Base")));
		Presets.Store(Named(TEXT("Storm"), TEXT("Rain")));
		Presets.Store(Named(TEXT("TIDE"), TEXT("Swell")));

		TestEqual(TEXT("Stored"), Presets.Num(), 2);
		TestTrue(TEXT("Is stored"), Presets.IsStored(TEXT("tide")));

		if (TestNotNull(TEXT("Tide"), Presets.Find(TEXT("tide"))))
		{
			TestEqual(TEXT("Its layer"), Presets.Find(TEXT("tide"))->Layers[0].Name, FString(TEXT("Swell")));
		}

		TestEqual(TEXT("First"), Presets.All()[0].Layers[0].Name, FString(TEXT("Swell")));
	});

	It(TEXT("gives a removed preset as it was, once"), [this]() {
		FScreenPresets Presets;
		Presets.Store(Named(TEXT("Tide"), TEXT("Base")));

		const TOptional<FPerihelionScreenPreset> Removed = Presets.Remove(TEXT("tide"));

		if (TestTrue(TEXT("Removed"), Removed.IsSet()))
		{
			TestEqual(TEXT("Its layer"), Removed->Layers[0].Name, FString(TEXT("Base")));
		}

		TestFalse(TEXT("Removed again"), Presets.Remove(TEXT("tide")).IsSet());
		TestNull(TEXT("Found"), Presets.Find(TEXT("Tide")));
	});

	It(TEXT("have room for a preset under a name they hold, and for a new one until they are full"), [this]() {
		FScreenPresets Presets;

		while (Presets.Num() < FScreenPresets::MostStored - 1)
		{
			Presets.Store(Named(*FString::Printf(TEXT("p%d"), Presets.Num()), TEXT("Base")));
		}

		TestFalse(TEXT("The last new one"), Presets.FirstWithoutRoom({TEXT("Tide"), TEXT("P0"), TEXT("TIDE")}).IsSet());
		TestEqual(TEXT("One more"), Presets.FirstWithoutRoom({TEXT("P0"), TEXT("Tide"), TEXT("Storm")}).Get(INDEX_NONE), 2);

		Presets.Store(Named(TEXT("Tide"), TEXT("Base")));
		TestFalse(TEXT("One of the full desk's own"), Presets.FirstWithoutRoom({TEXT("tide")}).IsSet());
		TestEqual(TEXT("A new one"), Presets.FirstWithoutRoom({TEXT("Storm")}).Get(INDEX_NONE), 0);
	});

	It(TEXT("give a use the stack of the preset it names, or its own"), [this]() {
		FScreenPresets Presets;
		Presets.Store(Named(TEXT("Tide"), TEXT("Base")));

		FPerihelionScreenUse Use;
		Use.Layers.AddDefaulted_GetRef().Name = TEXT("Own");
		TestEqual(TEXT("Its own layer"), Presets.StackOf(Use)[0].Name, FString(TEXT("Own")));

		Use.Layers.Reset();
		Use.Preset = TEXT("TIDE");

		if (TestEqual(TEXT("The preset's layers"), Presets.StackOf(Use).Num(), 1))
		{
			TestEqual(TEXT("The preset's layer"), Presets.StackOf(Use)[0].Name, FString(TEXT("Base")));
		}

		Use.Preset = TEXT("Storm");
		TestTrue(TEXT("None of a preset that is not stored"), Presets.StackOf(Use).IsEmpty());
	});
}

#endif

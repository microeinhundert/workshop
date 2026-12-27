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
}

#endif

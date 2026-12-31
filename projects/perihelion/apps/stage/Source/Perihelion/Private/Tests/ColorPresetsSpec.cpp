#include "Misc/AutomationTest.h"

#include "Stage/ColorPresets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The desk's colour presets by their names.
 */
BEGIN_DEFINE_SPEC(FColorPresetsSpec, "Perihelion.ColorPresets", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

/**
 * A preset under a name.
 */
static FPerihelionColorPreset Named(const FString& Name)
{
	FPerihelionColorPreset Preset;
	Preset.Name = Name;

	return Preset;
}

END_DEFINE_SPEC(FColorPresetsSpec)

void FColorPresetsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("have room for a preset under a name they hold, and for a new one until they are full"), [this]() {
		FColorPresets Presets;

		while (Presets.Num() < FColorPresets::MostStored - 1)
		{
			Presets.Store(Named(FString::Printf(TEXT("p%d"), Presets.Num())));
		}

		TestFalse(TEXT("The last new one"), Presets.FirstWithoutRoom({TEXT("Aisle"), TEXT("P0"), TEXT("AISLE")}).IsSet());
		TestEqual(TEXT("One more"), Presets.FirstWithoutRoom({TEXT("P0"), TEXT("Aisle"), TEXT("House")}).Get(INDEX_NONE), 2);

		Presets.Store(Named(TEXT("Aisle")));
		TestFalse(TEXT("One of the full desk's own"), Presets.FirstWithoutRoom({TEXT("aisle")}).IsSet());
		TestEqual(TEXT("A new one"), Presets.FirstWithoutRoom({TEXT("House")}).Get(INDEX_NONE), 0);
	});
}

#endif

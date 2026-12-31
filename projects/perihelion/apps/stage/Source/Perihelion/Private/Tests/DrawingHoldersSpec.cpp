#include "Misc/AutomationTest.h"

#include "Stage/DrawingHolders.h"
#include "Stage/ScreenPresets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the desk holds that shows a drawing.
 */
BEGIN_DEFINE_SPEC(FDrawingHoldersSpec, "Perihelion.DrawingHolders", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

private:
/**
 * The stored presets: Sign, whose layer Mark shows Logo, and Haze, whose layer Mark is masked with Veil.
 */
Perihelion::FScreenPresets Presets;

/**
 * A preset of one layer named Mark, which shows a drawing or is masked with one.
 */
static FPerihelionScreenPreset Named(const TCHAR* const Name, const TCHAR* const Shown, const TCHAR* const Mask)
{
	FPerihelionScreenPreset Preset;
	Preset.Name = Name;
	FPerihelionScreenLayer& Layer = Preset.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("Mark");
	Layer.Drawing = Shown;
	Layer.Mask.Drawing = Mask;

	return Preset;
}

/**
 * Tests which presets show a drawing, by their names, and how many of some uses do.
 */
void TestHolders(const TCHAR* const Drawing, const TConstArrayView<const FPerihelionScreenUse*> Uses, const TCHAR* const Names, const int32 Count)
{
	const Perihelion::FDrawingHolders Holders = Perihelion::FDrawingHolders::Of(Drawing, Presets, Uses);
	const FString Found = FString::JoinBy(Holders.Presets, TEXT(", "), [](const FPerihelionScreenPreset* const Preset) {
		return Preset->Name;
	});
	TestEqual(FString::Printf(TEXT("The presets that show %s"), Drawing), Found, FString(Names));
	TestEqual(FString::Printf(TEXT("The uses that show %s"), Drawing), Holders.Uses.Num(), Count);
	TestEqual(FString::Printf(TEXT("Whether nothing shows %s"), Drawing), Holders.IsEmpty(), Found.IsEmpty() && Count == 0);
}

END_DEFINE_SPEC(FDrawingHoldersSpec)

void FDrawingHoldersSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Presets = {};
		Presets.Store(Named(TEXT("Sign"), TEXT("Logo"), TEXT("")));
		Presets.Store(Named(TEXT("Haze"), TEXT(""), TEXT("Veil")));
	});

	It(TEXT("are the presets with a layer that shows it or is masked with it, however its name is written"), [this]() {
		TestHolders(TEXT("LOGO"), {}, TEXT("Sign"), 0);
		TestHolders(TEXT("veil"), {}, TEXT("Haze"), 0);
		TestHolders(TEXT("Wave"), {}, TEXT(""), 0);

		Presets.Store(Named(TEXT("Both"), TEXT("Veil"), TEXT("Logo")));
		TestHolders(TEXT("Logo"), {}, TEXT("Sign, Both"), 0);
	});

	It(TEXT("are the uses that show it by a preset, by layers of their own or by an override"), [this]() {
		FPerihelionScreenUse Following;
		Following.Preset = TEXT("SIGN");
		FPerihelionScreenUse Own;
		Own.Layers = Named(TEXT(""), TEXT("Wave"), TEXT("")).Layers;
		const FPerihelionScreenUse* const Uses[] = {&Following, &Own};
		TestHolders(TEXT("Logo"), Uses, TEXT("Sign"), 1);
		TestHolders(TEXT("wave"), Uses, TEXT(""), 1);
		TestHolders(TEXT("Veil"), Uses, TEXT("Haze"), 0);

		FPerihelionScreenOverride& Override = Following.Overrides.AddDefaulted_GetRef();
		Override.Name = TEXT("Mark");
		Override.Drawing = TEXT("Wave");
		Override.Mask.Drawing = TEXT("Crest");
		TestHolders(TEXT("Wave"), Uses, TEXT(""), 2);
		TestHolders(TEXT("Crest"), Uses, TEXT(""), 1);
	});
}

#endif

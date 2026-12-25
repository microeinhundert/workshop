#include "Misc/AutomationTest.h"

#include "HAL/IConsoleManager.h"

#include "Bench/Alternation.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The bench's alternated variants: each starts from the console variables' values the run began with, so a variant is
 * measured with its own settings alone.
 */
BEGIN_DEFINE_SPEC(FAlternationSpec, "Perihelion.Alternation", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A console variable of the spec's own, 0 until a variant sets it, registered for each test and removed after it.
 */
IConsoleVariable* First = nullptr;

/**
 * Another, 7 until a variant sets it.
 */
IConsoleVariable* Second = nullptr;
END_DEFINE_SPEC(FAlternationSpec)

void FAlternationSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		First = IConsoleManager::Get().RegisterConsoleVariable(TEXT("Perihelion.Spec.AlternateFirst"), 0, TEXT("A variable Perihelion.Alternation's spec sets."), ECVF_Default);
		Second = IConsoleManager::Get().RegisterConsoleVariable(TEXT("Perihelion.Spec.AlternateSecond"), 7, TEXT("A variable Perihelion.Alternation's spec sets."), ECVF_Default);
	});

	AfterEach([this]() {
		IConsoleManager::Get().UnregisterConsoleObject(First);
		IConsoleManager::Get().UnregisterConsoleObject(Second);
	});

	It(TEXT("reads each variable the variants set once, with its value before the first variant"), [this]() {
		const Alternation::FStartingValues Start = Alternation::FStartingValues::Of({TEXT("Perihelion.Spec.AlternateFirst 1 & Perihelion.Spec.AlternateSecond 2"), TEXT("Perihelion.Spec.AlternateFirst 3 & stat unit")});

		TestEqual(TEXT("Variables"), FString::Join(Start.Names(), TEXT(", ")), TEXT("Perihelion.Spec.AlternateFirst, Perihelion.Spec.AlternateSecond"));
	});

	It(TEXT("starts each variant from the values the run began with, though two variants set the same variable differently"), [this]() {
		const TArray<FString> Variants = {TEXT("Perihelion.Spec.AlternateFirst 1 & Perihelion.Spec.AlternateSecond 2"), TEXT("Perihelion.Spec.AlternateFirst 3")};
		const Alternation::FStartingValues Start = Alternation::FStartingValues::Of(Variants);

		Alternation::Run(Variants[0], Start, nullptr);
		TestEqual(TEXT("The first variable in the first variant"), First->GetInt(), 1);
		TestEqual(TEXT("The second variable in the first variant"), Second->GetInt(), 2);

		Alternation::Run(Variants[1], Start, nullptr);
		TestEqual(TEXT("The first variable in the second variant"), First->GetInt(), 3);
		TestEqual(TEXT("The second variable, which only the first variant sets, back where the run began"), Second->GetInt(), 7);

		Start.Restore();
		TestEqual(TEXT("The first variable after the run"), First->GetInt(), 0);
	});
}

#endif

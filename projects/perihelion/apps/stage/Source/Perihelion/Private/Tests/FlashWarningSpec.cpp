#include "Misc/AutomationTest.h"

#include "Input/Events.h"
#include "Input/NavigationReply.h"
#include "InputCoreTypes.h"

#include "Stage/FlickerLimit.h"
#include "Warning/FlashCurve.h"
#include "Warning/FlashWarning.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the flash warning does with a viewer's keys and tells its host, without a window. How it looks is for a capture
 * to show, and that it takes the focus for a run of the game.
 */
BEGIN_DEFINE_SPEC(FFlashWarningSpec, "Perihelion.FlashWarning", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * Whether the host has the flashes softened.
 */
bool bAreSoftened = false;

/**
 * How often the viewer started the show.
 */
int32 Starts = 0;

/**
 * A warning whose host does what it is told.
 */
TSharedRef<Perihelion::SFlashWarning> Open(const bool bIsSettled = false)
{
	return SNew(Perihelion::SFlashWarning)
		.IsSettled(bIsSettled)
		.AreFlashesSoftened_Lambda([this]() {
		return bAreSoftened;
	})
		.OnSoftened_Lambda([this](const bool bShouldSoften) {
		bAreSoftened = bShouldSoften;
	}).OnStart_Lambda([this]() {
		++Starts;
	});
}

/**
 * Presses a key on a control and lets it go.
 */
static void Press(SWidget& Control, const FKey& Key)
{
	const FKeyEvent Event(Key, FModifierKeysState(), 0, false, 0, 0);
	Control.OnKeyDown(FGeometry(), Event);
	Control.OnKeyUp(FGeometry(), Event);
}

/**
 * The control the focus moves to from another one.
 */
static TSharedPtr<SWidget> NextFrom(Perihelion::SFlashWarning& Warning, const EUINavigation Direction)
{
	return Warning.OnNavigation(FGeometry(), FNavigationEvent(FModifierKeysState(), 0, Direction, ENavigationGenesis::Keyboard)).GetFocusRecipient();
}

/**
 * Lets a warning run for a time, seconds, at 60 frames a second.
 */
static void Run(Perihelion::SFlashWarning& Warning, const double Seconds)
{
	constexpr double Frame = 1.0 / 60.0;
	const int32 Frames = FMath::CeilToInt32(Seconds / Frame);

	for (int32 Index = 0; Index < Frames; ++Index)
	{
		Warning.Tick(FGeometry(), Index * Frame, static_cast<float>(Frame));
	}
}

END_DEFINE_SPEC(FFlashWarningSpec)

void FFlashWarningSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		bAreSoftened = false;
		Starts = 0;
	});

	It(TEXT("starts the show with Enter, Space and the controller's lower button"), [this]() {
		const TSharedRef<SFlashWarning> Warning = Open();

		for (const FKey& Key : {EKeys::Enter, EKeys::SpaceBar, EKeys::Virtual_Gamepad_Accept.GetVirtualKey()})
		{
			Starts = 0;
			Press(*Warning->Control(EFlashWarningControl::Start), Key);
			TestEqual(Key.ToString(), Starts, 1);
		}

		TestFalse(TEXT("The choice is untouched"), bAreSoftened);
	});

	It(TEXT("asks for softened flashes with the switch, and for flashes again"), [this]() {
		const TSharedRef<SFlashWarning> Warning = Open();
		Press(*Warning->Control(EFlashWarningControl::Choice), EKeys::SpaceBar);
		TestTrue(TEXT("Softened"), bAreSoftened);
		Press(*Warning->Control(EFlashWarningControl::Choice), EKeys::SpaceBar);
		TestFalse(TEXT("Flashing"), bAreSoftened);
		TestEqual(TEXT("Nothing starts"), Starts, 0);
	});

	It(TEXT("moves between its two controls up, down and with Tab, and never out of the warning"), [this]() {
		const TSharedRef<SFlashWarning> Warning = Open();
		TestTrue(TEXT("Up from the button"), NextFrom(*Warning, EUINavigation::Up) == Warning->Control(EFlashWarningControl::Choice));
		TestTrue(TEXT("Tab from the button"), NextFrom(*Warning, EUINavigation::Next) == Warning->Control(EFlashWarningControl::Choice));
		const FNavigationReply Sideways = Warning->OnNavigation(FGeometry(), FNavigationEvent(FModifierKeysState(), 0, EUINavigation::Left, ENavigationGenesis::Keyboard));
		TestTrue(TEXT("Sideways stays"), Sideways.GetBoundaryRule() == EUINavigationRule::Stop);
	});

	It(TEXT("eases away within half a second once it is told to leave, and is gone at once where it stands settled"), [this]() {
		const TSharedRef<SFlashWarning> Warning = Open();
		Run(*Warning, 1.0);
		TestFalse(TEXT("There until it is told"), Warning->HasLeft());
		Warning->Leave();
		Run(*Warning, 0.1);
		TestFalse(TEXT("On its way"), Warning->HasLeft());
		Run(*Warning, 0.4);
		TestTrue(TEXT("Gone"), Warning->HasLeft());

		const TSharedRef<SFlashWarning> Settled = Open(true);
		Run(*Settled, 0.01);
		TestEqual(TEXT("Complete from its first frame"), Settled->GetRenderOpacity(), 1.0f);
		Settled->Leave();
		Run(*Settled, 0.01);
		TestTrue(TEXT("Gone at once"), Settled->HasLeft());
	});

	It(TEXT("says how many flashes a second the stage lets through at most"), [this]() {
		TestTrue(SFlashWarning::Warning().ToString(), SFlashWarning::Warning().ToString().Contains(FString::Printf(TEXT("%d times a second"), FlashLimits::MostASecond)));
	});

	It(TEXT("keeps the size of its design down to 720 lines, grows on a larger window and shrinks only where it would not fit"), [this]() {
		constexpr double Panel = 480.0;
		TestEqual(TEXT("1080 lines"), SFlashWarning::ScaleFor(1080.0, 1.0, Panel), 1.0);
		TestEqual(TEXT("720 lines"), SFlashWarning::ScaleFor(720.0, 1.0, Panel), 1.0);
		TestEqual(TEXT("2160 lines"), SFlashWarning::ScaleFor(2160.0, 1.0, Panel), 2.0);
		TestEqual(TEXT("1440 lines at two pixels a point"), SFlashWarning::ScaleFor(1440.0, 2.0, Panel), 2.0);
		const double Low = SFlashWarning::ScaleFor(360.0, 1.0, Panel);
		TestTrue(TEXT("360 lines"), Low > 0.5 && Low * Panel < 360.0);
	});

	It(TEXT("draws flashes as narrow peaks and softened ones as low, wide hills"), [this]() {
		// The middle of a hit, and a place well beside it.
		constexpr float Hit = 0.125f;
		constexpr float Beside = 0.08f;
		TestEqual(TEXT("A flash's peak"), SFlashCurve::LightAt(Hit, 0.0f), 1.0f);
		TestTrue(TEXT("Dark beside it"), SFlashCurve::LightAt(Beside, 0.0f) < 0.05f);
		TestTrue(TEXT("A glow's peak"), SFlashCurve::LightAt(Hit, 1.0f) < 0.4f);
		TestTrue(TEXT("Lit beside it"), SFlashCurve::LightAt(Beside, 1.0f) > 0.15f);
	});
}

#endif

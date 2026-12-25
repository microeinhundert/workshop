#include "Misc/AutomationTest.h"

#include "Framework/Application/SlateApplication.h"
#include "Input/Events.h"
#include "Input/HittestGrid.h"
#include "InputCoreTypes.h"
#include "Layout/WidgetPath.h"
#include "Rendering/DrawElements.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/SVirtualWindow.h"

#include "Warning/FlashWarning.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the flash warning does with a keyboard, a controller and a pointer that reach it as the engine sends them: to a
 * window, which finds the widget that has the focus or lies under the pointer. The window is one that draws nowhere:
 * that the game's own window has the system's input, and gives the button the focus, is for a run of the game to show.
 */
BEGIN_DEFINE_SPEC(FFlashWarningInputSpec, "Perihelion.FlashWarningInput", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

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
 * The window the warning lies in.
 */
TSharedPtr<SVirtualWindow> Window;

/**
 * The warning, whose host does what it is told.
 */
TSharedPtr<Perihelion::SFlashWarning> Warning;

/**
 * One of the warning's two controls.
 */
TSharedRef<SWidget> Control(const Perihelion::EFlashWarningControl Which) const
{
	return Warning->Control(Which);
}

/**
 * Whether a control has the focus.
 */
bool IsFocused(const Perihelion::EFlashWarningControl Which) const
{
	return FSlateApplication::Get().GetUserFocusedWidget(0) == Control(Which);
}

/**
 * Runs a frame of the window, which lays the warning out, ticks it and notes where each widget lies.
 */
void Draw() const
{
	Window->SlatePrepass();
	FSlateWindowElementList Elements(Window);
	Window->PaintWindow(0.0, 0.0f, Elements, FWidgetStyle(), true);
}

/**
 * Presses a key of the keyboard or a button of the controller and lets it go.
 */
static void Press(const FKey& Key, const bool bIsShifted = false)
{
	const FModifierKeysState Modifiers(bIsShifted, false, false, false, false, false, false, false, false);
	const FKeyEvent Event(Key, Modifiers, 0, false, 0, 0);
	FSlateApplication::Get().ProcessKeyDownEvent(Event);
	FSlateApplication::Get().ProcessKeyUpEvent(Event);
}

/**
 * Moves the pointer to a place on a widget, as shares of its width and height, and clicks what lies on top there.
 */
void Click(const SWidget& Widget, const FVector2f& Share) const
{
	FSlateApplication& Slate = FSlateApplication::Get();
	const FVector2D Place(Widget.GetCachedGeometry().GetAbsolutePositionAtCoordinates(Share));
	TArray<FWidgetAndPointer> Under = Window->GetHittestGrid().GetBubblePath(Place, 0.0f, false, 0);

	if (Under.IsEmpty())
	{
		return;
	}

	const FWidgetPath Path(Under);
	const FPointerEvent Moved(0, Place, Place, TSet<FKey>(), EKeys::Invalid, 0.0f, FModifierKeysState());
	const FPointerEvent Down(0, Place, Place, TSet<FKey>({EKeys::LeftMouseButton}), EKeys::LeftMouseButton, 0.0f, FModifierKeysState());
	const FPointerEvent Up(0, Place, Place, TSet<FKey>(), EKeys::LeftMouseButton, 0.0f, FModifierKeysState());
	Slate.RoutePointerMoveEvent(Path, Moved, false);
	Slate.RoutePointerDownEvent(Path, Down);
	Slate.RoutePointerUpEvent(Path, Up);
}

END_DEFINE_SPEC(FFlashWarningInputSpec)

void FFlashWarningInputSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		bAreSoftened = false;
		Starts = 0;

		/**
		 * What the host has.
		 */
		const auto Softened = [this]() {
			return bAreSoftened;
		};

		/**
		 * The host takes the choice.
		 */
		const auto Choose = [this](const bool bShouldSoften) {
			bAreSoftened = bShouldSoften;
		};

		/**
		 * The host counts the starts.
		 */
		const auto Start = [this]() {
			++Starts;
		};

		Warning = SNew(SFlashWarning).IsSettled(true).AreFlashesSoftened_Lambda(Softened).OnSoftened_Lambda(Choose).OnStart_Lambda(Start);
		Window = SNew(SVirtualWindow).Size(FVector2D(1920.0, 1080.0));

		// The warning lies in a widget that takes the focus where a click reaches it, as the game's viewport does.
		Window->SetContent(SNew(SButton).ContentPadding(FMargin(0.0f))[Warning.ToSharedRef()]);
		FSlateApplication::Get().RegisterVirtualWindow(Window.ToSharedRef());

		// The first frame finds the panel's size, and the second lays it out at that size.
		Draw();
		Draw();

		// The game hands its input to the button as it opens the warning.
		FSlateApplication::Get().SetUserFocus(0, Control(EFlashWarningControl::Start));
	});

	AfterEach([this]() {
		FSlateApplication::Get().ClearAllUserFocus();
		FSlateApplication::Get().UnregisterVirtualWindow(Window.ToSharedRef());
		Window.Reset();
		Warning.Reset();
	});

	It(TEXT("starts the show from its button with Enter, Space and the controller's lower button"), [this]() {
		TestTrue(TEXT("The button has the focus"), IsFocused(EFlashWarningControl::Start));

		for (const FKey& Key : {EKeys::Enter, EKeys::SpaceBar, EKeys::Virtual_Gamepad_Accept.GetVirtualKey()})
		{
			Starts = 0;
			Press(Key);
			TestEqual(Key.ToString(), Starts, 1);
		}

		TestFalse(TEXT("The choice is untouched"), bAreSoftened);
	});

	It(TEXT("moves the focus to the switch and back with the arrows, Tab, Shift and Tab, and the controller's cross"), [this]() {
		for (const FKey& Key : {EKeys::Up, EKeys::Down, EKeys::Tab, EKeys::Gamepad_DPad_Up, EKeys::Gamepad_DPad_Down})
		{
			Press(Key);
			TestTrue(Key.ToString() + TEXT(" to the switch"), IsFocused(EFlashWarningControl::Choice));
			Press(Key);
			TestTrue(Key.ToString() + TEXT(" to the button"), IsFocused(EFlashWarningControl::Start));
		}

		Press(EKeys::Tab, true);
		TestTrue(TEXT("Shift and Tab to the switch"), IsFocused(EFlashWarningControl::Choice));

		for (const FKey& Key : {EKeys::Left, EKeys::Right})
		{
			Press(Key);
			TestTrue(Key.ToString() + TEXT(" stays"), IsFocused(EFlashWarningControl::Choice));
		}

		TestEqual(TEXT("Nothing starts"), Starts, 0);
		TestFalse(TEXT("Nothing is chosen"), bAreSoftened);
	});

	It(TEXT("turns the switch on and off with Space, Enter and the controller's lower button"), [this]() {
		Press(EKeys::Up);

		for (const FKey& Key : {EKeys::SpaceBar, EKeys::Enter, EKeys::Virtual_Gamepad_Accept.GetVirtualKey()})
		{
			Press(Key);
			TestTrue(Key.ToString() + TEXT(" softens"), bAreSoftened);
			Press(Key);
			TestFalse(Key.ToString() + TEXT(" lets them flash"), bAreSoftened);
		}

		TestEqual(TEXT("Nothing starts"), Starts, 0);
	});

	It(TEXT("takes a click on either control, and keeps the focus where a click lands on neither"), [this]() {
		const FVector2f Middle(0.5f, 0.5f);
		const FVector2f Corner(0.02f, 0.02f);
		Click(*Control(EFlashWarningControl::Choice), Middle);
		TestTrue(TEXT("The switch softens"), bAreSoftened);
		TestTrue(TEXT("The switch has the focus"), IsFocused(EFlashWarningControl::Choice));
		Click(*Warning, Corner);
		TestTrue(TEXT("A click beside them leaves the focus"), IsFocused(EFlashWarningControl::Choice));
		TestEqual(TEXT("Nothing starts"), Starts, 0);
		Click(*Control(EFlashWarningControl::Start), Middle);
		TestEqual(TEXT("The button starts the show"), Starts, 1);
		TestTrue(TEXT("The choice stays"), bAreSoftened);
	});
}

#endif

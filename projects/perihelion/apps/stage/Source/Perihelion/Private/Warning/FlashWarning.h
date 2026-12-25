#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SCompoundWidget.h"

#include "Stage/LaunchSwitches.h"

namespace Perihelion
{
	/**
	 * The flash warning a viewer meets before the show: what flashes and whom it can harm, the switch that softens the
	 * flashes and the button that starts the show, over the stage, dimmed and out of focus. Keyboard, pointer and
	 * controller reach both controls. It knows nothing of who shows it: it reads the choice from its host, tells it
	 * what the viewer does and eases away once it is told to leave.
	 */
	class SFlashWarning final : public SCompoundWidget
	{
	public:
		/**
		 * Told whether the viewer wants the flashes softened.
		 */
		DECLARE_DELEGATE_OneParam(FOnSoftened, bool);

		/**
		 * What `SNew(SFlashWarning)` takes.
		 */
		SLATE_BEGIN_ARGS(SFlashWarning)
		{
		}

		/**
		 * Whether the flashes are softened now, as the switch and the pictogram show it.
		 */
		SLATE_ATTRIBUTE(bool, AreFlashesSoftened)

		/**
		 * The control that takes the first key.
		 */
		SLATE_ARGUMENT_DEFAULT(EFlashWarningControl, OpensOn) = EFlashWarningControl::Start;

		/**
		 * Whether it stands complete from its first frame and changes at once, for a picture of it.
		 */
		SLATE_ARGUMENT_DEFAULT(bool, IsSettled) = false;

		/**
		 * Told as the viewer moves the switch.
		 */
		SLATE_EVENT(FOnSoftened, OnSoftened)

		/**
		 * Told as the viewer starts the show.
		 */
		SLATE_EVENT(FSimpleDelegate, OnStart)

		SLATE_END_ARGS()

		/**
		 * Builds the panel and its controls.
		 */
		void Construct(const FArguments& Arguments);

		/**
		 * Starts to ease away, and takes no input from then on.
		 */
		void Leave();

		/**
		 * Whether it has eased away, so its host may take it down.
		 */
		bool HasLeft() const;

		/**
		 * One of its controls, which takes the keyboard's and the controller's focus.
		 */
		TSharedRef<SWidget> Control(EFlashWarningControl Which) const;

		/**
		 * What it says of the flashes, below its headline.
		 */
		static FText Warning();

		/**
		 * How many pixels of the screen a pixel of the panel's design takes, for a window's height in pixels, the
		 * screen's pixels per point and the height of the panel's design: one per point up to 1080 lines, more on a
		 * larger window, and less only where the window is lower than the panel.
		 */
		static double ScaleFor(double WindowHeight, double PixelsPerPoint, double PanelHeight);

		/**
		 * Eases it in or away and the switch across, and takes the focus back where a click beside the controls
		 * dropped it.
		 */
		void Tick(const FGeometry& AllottedGeometry, double CurrentTime, float DeltaTime) override;

		/**
		 * Moves the focus to the other control, up, down and with Tab.
		 */
		FNavigationReply OnNavigation(const FGeometry& MyGeometry, const FNavigationEvent& Event) override;

		/**
		 * Keeps a click beside the controls from the stage behind, and the focus where it is.
		 */
		FReply OnMouseButtonDown(const FGeometry& MyGeometry, const FPointerEvent& Event) override;

	private:
		/**
		 * The panel with all it says and its controls.
		 */
		TSharedRef<SWidget> BuildPanel();

		/**
		 * The choice to soften the flashes: its name, what it does and its switch. The whole row is the control.
		 */
		TSharedRef<SWidget> BuildChoice();

		/**
		 * The switch of that row, which shows the choice.
		 */
		TSharedRef<SWidget> BuildSwitch();

		/**
		 * The button that starts the show.
		 */
		TSharedRef<SWidget> BuildStart();

		/**
		 * Tells the host what the viewer chose.
		 */
		void Choose(ECheckBoxState State);

		/**
		 * How far the switch and the pictogram stand across to softened, 0 to 1.
		 */
		float Across() const;

		/**
		 * The panel's scale over that of the widget it stands in.
		 */
		float Scale() const;

		/**
		 * Notes which control has the focus, and gives it back where neither has.
		 */
		void KeepFocus();

		/**
		 * Whether the flashes are softened now.
		 */
		TAttribute<bool> AreFlashesSoftened;

		/**
		 * Told as the viewer moves the switch.
		 */
		FOnSoftened OnSoftened;

		/**
		 * Told as the viewer starts the show.
		 */
		FSimpleDelegate OnStart;

		/**
		 * The panel, measured to fit it into a low window.
		 */
		TSharedPtr<SWidget> Panel;

		/**
		 * The switch's row.
		 */
		TSharedPtr<SWidget> Choice;

		/**
		 * The button.
		 */
		TSharedPtr<SWidget> Start;

		/**
		 * The control that had the focus last, and has it back where it is dropped.
		 */
		TWeakPtr<SWidget> Focused;

		/**
		 * How far it has come in, 0 to 1, evenly in time.
		 */
		float Presence = 0.0f;

		/**
		 * How far the switch and the pictogram are across to softened, 0 to 1, evenly in time.
		 */
		float Softness = 0.0f;

		/**
		 * What `Scale` says, taken from the window at the last tick.
		 */
		float PanelScale = 1.0f;

		/**
		 * Whether it changes at once.
		 */
		bool bIsSettled = false;

		/**
		 * Whether it is on its way out.
		 */
		bool bIsLeaving = false;
	};
}

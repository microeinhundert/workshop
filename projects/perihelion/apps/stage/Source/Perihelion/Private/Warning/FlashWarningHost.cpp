#include "Warning/FlashWarningHost.h"

#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "UnrealClient.h"

#include "Warning/FlashWarning.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Where the warning lies over the viewport: above anything else that may.
		 */
		constexpr int32 OnTop = 100;

		/**
		 * Gives the keyboard, the pointer and the controller to a widget over the game, with the pointer shown, or back
		 * to the game, as the viewport had them from its start, where there is none.
		 */
		void GiveInput(const UWorld& World, const TSharedPtr<SWidget>& Widget)
		{
			APlayerController* const Player = World.GetFirstPlayerController();

			if (!Player)
			{
				return;
			}

			if (Widget)
			{
				Player->SetInputMode(FInputModeUIOnly().SetWidgetToFocus(Widget));
			}
			else
			{
				Player->SetInputMode(FInputModeGameOnly());
			}

			Player->SetShowMouseCursor(Widget.IsValid());
		}

		/**
		 * Has the picture a capture is about to take show what lies over the viewport. The engine's agent capture asks
		 * for one without (`AgentCapture.cpp`), at the end of a frame, so the same picture is asked for again before
		 * the next one is drawn.
		 */
		void ShowInPicture()
		{
			if (FScreenshotRequest::IsScreenshotRequested() && !FScreenshotRequest::ShouldShowUI())
			{
				// A copy, since asking anew clears the name first.
				const FString Name = FScreenshotRequest::GetFilename();
				FScreenshotRequest::RequestScreenshot(Name, true, false);
			}
		}
	}

	FFlashWarningHost::FFlashWarningHost(const TOptional<EFlashWarningControl>& Asked, FAnswer Answer) : Asked(Asked), Answer(MoveTemp(Answer))
	{
	}

	FFlashWarningHost::~FFlashWarningHost()
	{
		TakeDown();
	}

	void FFlashWarningHost::Follow(UWorld& World, const FPerihelionFlashes& Flashes)
	{
		bAreSoftened = Flashes.bAreSoftened.Get(false);
		const bool bIsAwaited = !Flashes.bIsWarningGiven.Get(true);

		if (Warning && !bIsAwaited && !bIsLeaving)
		{
			bIsLeaving = true;
			Warning->Leave();
			GiveInput(World, nullptr);
		}

		if (Warning && Warning->HasLeft())
		{
			TakeDown();
		}

		if (!Warning && bIsAwaited)
		{
			Open(World);
		}

		if (Asked)
		{
			ShowInPicture();
		}
	}

	void FFlashWarningHost::Open(UWorld& World)
	{
		Viewport = World.GetGameViewport();

		if (!Viewport.IsValid())
		{
			return;
		}

		/**
		 * What the desk has, so a client's change moves the switch too.
		 */
		const auto Softened = [this]() {
			return bAreSoftened;
		};

		/**
		 * Answers with the choice alone, so the warning stays up.
		 */
		const auto Choose = [this](const bool bShouldSoften) {
			FPerihelionFlashes Flashes;
			Flashes.bAreSoftened = bShouldSoften;
			Answer(Flashes);
		};

		/**
		 * Answers that the viewer has been warned, which lets the show play.
		 */
		const auto Start = [this]() {
			FPerihelionFlashes Flashes;
			Flashes.bIsWarningGiven = true;
			Answer(Flashes);
		};
		const EFlashWarningControl OpensOn = Asked.Get(EFlashWarningControl::Start);

		Warning = SNew(SFlashWarning).AreFlashesSoftened_Lambda(Softened).OpensOn(OpensOn).IsSettled(Asked.IsSet()).OnSoftened_Lambda(Choose).OnStart_Lambda(Start);
		bIsLeaving = false;
		Viewport->AddViewportWidgetContent(Warning.ToSharedRef(), OnTop);
		GiveInput(World, Warning->Control(OpensOn));
	}

	void FFlashWarningHost::TakeDown()
	{
		if (Warning && Viewport.IsValid())
		{
			Viewport->RemoveViewportWidgetContent(Warning.ToSharedRef());
		}

		Warning.Reset();
	}
}

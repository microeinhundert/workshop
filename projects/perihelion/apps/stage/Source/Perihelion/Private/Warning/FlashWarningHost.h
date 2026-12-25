#pragma once

#include "CoreMinimal.h"

#include "PerihelionFlashes.h"
#include "Stage/LaunchSwitches.h"

class UGameViewportClient;
class UWorld;

namespace Perihelion
{
	class SFlashWarning;

	/**
	 * Puts the flash warning up over the game's viewport while the stage waits for it to be answered, and takes it down
	 * once it is, whoever answers. While it is up the keyboard, the pointer and the controller are the warning's.
	 */
	class FFlashWarningHost final
	{
	public:
		/**
		 * Told what the viewer answers: the choice as the switch moves, and that the warning is given with the button.
		 */
		using FAnswer = TFunction<void(const FPerihelionFlashes&)>;

		/**
		 * Takes the control the warning opens on, where the run asked to see it (`FLaunchSwitches::Warning`), and who
		 * hears the viewer's answers.
		 */
		FFlashWarningHost(const TOptional<EFlashWarningControl>& Asked, FAnswer Answer);

		/**
		 * Takes the warning down where it is up.
		 */
		~FFlashWarningHost();

		/**
		 * Not copied: it owns what it put on the viewport.
		 */
		FFlashWarningHost(const FFlashWarningHost&) = delete;

		/**
		 * Not assigned either.
		 */
		FFlashWarningHost& operator=(const FFlashWarningHost&) = delete;

		/**
		 * Puts the warning up, moves its switch or sends it away as the desk has it now (`FDesk::Flashes`): once a
		 * tick.
		 */
		void Follow(UWorld& World, const FPerihelionFlashes& Flashes);

	private:
		/**
		 * Puts the warning up and gives it the input.
		 */
		void Open(UWorld& World);

		/**
		 * Takes the warning off the viewport.
		 */
		void TakeDown();

		/**
		 * The control the warning opens on where the run asked to see it.
		 */
		TOptional<EFlashWarningControl> Asked;

		/**
		 * Who hears the viewer's answers.
		 */
		FAnswer Answer;

		/**
		 * The warning, while it is on the viewport.
		 */
		TSharedPtr<SFlashWarning> Warning;

		/**
		 * The viewport the warning is on.
		 */
		TWeakObjectPtr<UGameViewportClient> Viewport;

		/**
		 * Whether the flashes are softened, as the desk last had it.
		 */
		bool bAreSoftened = false;

		/**
		 * Whether the warning was told to leave.
		 */
		bool bIsLeaving = false;
	};
}

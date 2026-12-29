#pragma once

#include "CoreMinimal.h"

#include "HallSound/AnnouncementFetch.h"
#include "HallSound/SoundCue.h"

namespace Perihelion
{
	/**
	 * The voice of the opening: the two sounds of an announcement, fetched from the Launcher by the announcement's ID
	 * as a show starts, and handed on as cues at their beats (`Opening::GreetingBeat`, `Opening::WelcomeBeat`). The
	 * opening never waits for it. A part is spoken only where it has come, whole and as a sound, before the moment it
	 * starts at; any other is left out, and the log says once which and why. Another announcement, or none, takes the
	 * place of the one before: its fetches end, and nothing of it comes after.
	 */
	class FOpeningVoice
	{
	public:
		/**
		 * How loud the voice is, a multiple of the level the Launcher hands it over at, which peaks 1 dB under full
		 * scale: the loudest of the opening's sounds, with room left for what plays under it.
		 */
		static constexpr float Gain = 0.7f;

		/**
		 * A voice that asks the Launcher at a port of the loopback address; one without a port has nobody to ask,
		 * and speaks nothing.
		 */
		explicit FOpeningVoice(TOptional<int32> Port);

		/**
		 * The moment of the opening a part starts at, seconds.
		 */
		static double MomentOf(AnnouncementFetch::EPart Part);

		/**
		 * Fetches the sounds of an announcement, in place of what was fetched before.
		 */
		void Announce(FStringView Id);

		/**
		 * Lets go of the announcement: of what is still fetched, and of what has come and was not handed on.
		 */
		void Drop();

		/**
		 * The cues of the parts that have come since this was last asked and start no earlier than a moment of the
		 * opening, seconds: the earliest a sound can still be heard whole from. A part that has not come by then, came
		 * later, or is no sound, is given up here.
		 */
		TArray<FSoundCue> Due(double Reachable);

	private:
		/**
		 * One sound of the announcement.
		 */
		struct FPart
		{
			/**
			 * Which it is.
			 */
			AnnouncementFetch::EPart Part = AnnouncementFetch::EPart::Greeting;

			/**
			 * Its fetch, while it is awaited.
			 */
			AnnouncementFetch::FFetch Asked;

			/**
			 * What the fetch ended in; empty until it has. The fetch writes it, which may outlive the voice by the call
			 * it is made in.
			 */
			TSharedPtr<TOptional<AnnouncementFetch::FOutcome>> Came;
		};

		/**
		 * Gives a part up, and says why in the log.
		 */
		static void LeaveOut(AnnouncementFetch::EPart Part, FStringView Reason);

		/**
		 * The Launcher's port; none where no Launcher started the stage.
		 */
		TOptional<int32> Port;

		/**
		 * The parts that are awaited or have come, and were neither handed on nor given up.
		 */
		TArray<FPart> Open;
	};
}

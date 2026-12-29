#pragma once

#include <atomic>

#include "CoreMinimal.h"

#include "HallSound/AnnouncementFetch.h"
#include "HallSound/SoundCue.h"

namespace Perihelion
{
	/**
	 * The voice of the opening: the two sounds of an announcement, fetched from the Launcher by the announcement's ID
	 * as a show starts, and handed on as cues at their beats (`Opening::GreetingBeat`, `Opening::WelcomeBeat`). The
	 * opening never waits for it. A part is spoken only where it is ready, whole and as a sound of the output's rate,
	 * before the moment it starts at, and is no longer than the opening has room for; any other is left out, and the
	 * log says once which and why. Another announcement, or none, takes the place of the one before: its fetches end,
	 * and nothing of it comes after.
	 *
	 * A part is brought to the output's rate on a thread of the engine's tasks as its fetch ends, never on the game
	 * thread: the conversion of the longest welcome takes a few hundredths of a second, which the picture would
	 * stand still for. The task works on what it holds alone, a clip and the place its result goes, so it needs
	 * neither the voice nor a world, and what it makes for a voice that has let go of it is thrown away with it.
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
		 * What does a piece of work away from the game thread, some time after it is handed over.
		 */
		using FWorker = TFunction<void(TUniqueFunction<void()>&&)>;

		/**
		 * A voice that asks the Launcher at a port of the loopback address; one without a port has nobody to ask,
		 * and speaks nothing. Its parts are made ready by the engine's tasks, or by a worker a check hands it.
		 */
		explicit FOpeningVoice(TOptional<int32> Port, FWorker Worker = OnTasks());

		/**
		 * The worker that hands work to the engine's tasks.
		 */
		static FWorker OnTasks();

		/**
		 * How many parts of any voice of this program are awaited: asked for, or being made ready, and neither there
		 * nor let go. A check waits by it for exactly what it has to wait for.
		 */
		static int32 Awaited();

		/**
		 * The moment of the opening a part starts at, seconds.
		 */
		static double MomentOf(AnnouncementFetch::EPart Part);

		/**
		 * How long a part may last to be spoken, seconds: a greeting until the welcome starts, and a welcome as long
		 * as the bed leaves it room (`OpeningSound::LongestWelcomeSeconds`), and a little over.
		 */
		static double LongestOf(AnnouncementFetch::EPart Part);

		/**
		 * Fetches the sounds of an announcement, in place of what was fetched before, and makes each ready at the
		 * rate of the output it will be heard from, frames a second.
		 */
		void Announce(FStringView Id, int32 SampleRate);

		/**
		 * Lets go of the announcement: of what is still fetched, and of what has come and was not handed on.
		 */
		void Drop();

		/**
		 * The cues of the parts that are ready since this was last asked and start no earlier than a moment of the
		 * opening, seconds: the earliest a sound can still be heard whole from. Their clips have the rate of the
		 * output, frames a second, so nothing is left to convert. A part that is not ready by then, is too long, is no
		 * sound, or was made ready for another rate, is given up here.
		 */
		TArray<FSoundCue> Due(double Reachable, int32 SampleRate);

	private:
		/**
		 * What a part's fetch ended in, once it is ready: the sound at the output's rate, or why there is none.
		 */
		struct FReady
		{
			/**
			 * The sound or the reason. Written once, by the game thread or by the task that converts, before
			 * `bIsThere` is set; read by the game thread alone, after it.
			 */
			TOptional<TValueOrError<TSharedRef<const FSoundClip>, FString>> Outcome;

			/**
			 * When the outcome was written, seconds of the platform's clock. Written and read as the outcome is.
			 */
			double CameAt = 0.0;

			/**
			 * Whether the outcome is written.
			 */
			std::atomic<bool> bIsThere = false;

			/**
			 * A part that is awaited from here on.
			 */
			FReady();

			/**
			 * Not awaited any more, whether it came or not.
			 */
			~FReady();

			/**
			 * Writes the outcome, once.
			 */
			void Come(TValueOrError<TSharedRef<const FSoundClip>, FString>&& Result);
		};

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
			 * Where its outcome goes. The fetch and the task that converts hold it too, and either may outlive the
			 * voice.
			 */
			TSharedRef<FReady> Ready;
		};

		/**
		 * Takes what a fetch ended in: an error and a sound that is too long are ready at once, as why there is none,
		 * and any other sound is handed to a task that brings it to the rate.
		 */
		static void Take(const TSharedRef<FReady>& Ready, AnnouncementFetch::EPart Part, AnnouncementFetch::FOutcome&& Outcome, int32 SampleRate, const FWorker& Worker);

		/**
		 * Gives a part up, and says why in the log.
		 */
		static void LeaveOut(AnnouncementFetch::EPart Part, FStringView Reason);

		/**
		 * The Launcher's port; none where no Launcher started the stage.
		 */
		TOptional<int32> Port;

		/**
		 * What makes the parts ready.
		 */
		FWorker Worker;

		/**
		 * The parts that are awaited or have come, and were neither handed on nor given up.
		 */
		TArray<FPart> Open;

		/**
		 * The frames since an announcement was asked for, for the log: whether the picture stood still for a part.
		 */
		struct FWatch
		{
			/**
			 * When the announcement was asked for, seconds of the platform's clock.
			 */
			double AskedAt = 0.0;

			/**
			 * How many frames were seen since.
			 */
			int32 Frames = 0;

			/**
			 * How long the longest of them took, seconds.
			 */
			double Longest = 0.0;

			/**
			 * How many frames were seen after the last part was handed on or given up.
			 */
			int32 After = 0;
		};

		/**
		 * The watch of the announcement that was asked for last, until the log has what it saw.
		 */
		TOptional<FWatch> Watch;

		/**
		 * Sees one frame of the watch, and tells the log what it saw once the frames after the last part have passed.
		 */
		void See();
	};
}

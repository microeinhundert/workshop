#include "HallSound/AnnouncementFetch.h"

namespace Perihelion::AnnouncementFetch
{
	namespace
	{
		/**
		 * The name of a sound's file below its announcement, as the Launcher serves it.
		 */
		const TCHAR* FileOf(const EPart Part)
		{
			switch (Part)
			{
				case EPart::Greeting:
					return TEXT("/greeting.wav");
				case EPart::Welcome:
					return TEXT("/welcome.wav");
			}

			checkNoEntry();
			return TEXT("");
		}
	}

	TOptional<FString> AddressOf(const int32 Port, const FStringView Id, const EPart Part)
	{
		return FileFetch::AddressOf(Port, TEXTVIEW("/"), Id, FileOf(Part));
	}

	FileFetch::FFetch Fetch(const int32 Port, const FStringView Id, const EPart Part, TFunction<void(FOutcome&&)> OnDone)
	{
		return FileFetch::Fetch(AddressOf(Port, Id, Part), {.MostBytes = SoundClips::MostWavBytes(LongestSeconds), .TimeoutSeconds = TimeoutSeconds}, [OnDone = MoveTemp(OnDone)](FileFetch::FOutcome&& File) {
			OnDone(File.HasError() ? FOutcome(MakeError(File.StealError())) : SoundClips::OfWav(File.GetValue(), LongestSeconds));
		});
	}
}

#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "HallSound/SoundClip.h"

/**
 * How the stage gets the voice of an announcement: from the Launcher that started it, which serves the sounds of its
 * announcements on the loopback address by their ID and tells the stage its port. Neither a file nor an address is ever
 * asked for by name, and what is fetched is played from memory, never saved as an asset.
 */
namespace Perihelion::AnnouncementFetch
{
	/**
	 * The two sounds of an announcement.
	 */
	enum class EPart : uint8
	{
		/**
		 * The words before the artist's name.
		 */
		Greeting,

		/**
		 * The words that name the artist.
		 */
		Welcome,
	};

	/**
	 * What a fetch ends in: the sound, or why there is none.
	 */
	using FOutcome = TValueOrError<FSoundClip, FString>;

	/**
	 * The environment variable the Launcher hands its port over in.
	 */
	inline constexpr const TCHAR* PortVariable = TEXT("PERIHELION_ANNOUNCEMENTS_PORT");

	/**
	 * How long a sound may take to come, seconds: the Launcher answers once the voice has spoken it.
	 */
	inline constexpr float TimeoutSeconds = 20.0f;

	/**
	 * The port a text names, as the Launcher writes it; none where it names no port.
	 */
	TOptional<int32> PortOf(const FString& Text);

	/**
	 * The port of the Launcher that started this stage; none where none did.
	 */
	TOptional<int32> Port();

	/**
	 * The address of a sound on the loopback address; none where the ID is
	 * not one of 64 small hexadecimal digits, as a path or an address is not.
	 */
	TOptional<FString> AddressOf(int32 Port, FStringView Id, EPart Part);

	/**
	 * A sound that is being fetched, held by who asked for it. What the fetch ends in is handed over only while this
	 * is held: letting it go, or putting another fetch in its place, ends the fetch, and nothing of it comes after.
	 */
	class FFetch
	{
	public:
		/**
		 * A fetch of nothing.
		 */
		FFetch();

		/**
		 * Takes a fetch over from another holder.
		 */
		FFetch(FFetch&& Other);

		/**
		 * Ends the fetch it held and takes another over.
		 */
		FFetch& operator=(FFetch&& Other);

		/**
		 * Ends the fetch.
		 */
		~FFetch();

	private:
		friend FFetch Fetch(int32 Port, FStringView Id, EPart Part, TFunction<void(FOutcome&&)> OnDone);

		struct FAsked;

		/**
		 * Holds a request.
		 */
		explicit FFetch(TSharedRef<FAsked> Asked);

		/**
		 * The request; none where nothing is fetched. Its answer looks for it, and hands nothing over once it is gone.
		 */
		TSharedPtr<FAsked> Asked;
	};

	/**
	 * Fetches a sound and hands it over on the game thread, once, for as long as what it returns is held. What cannot
	 * be asked for is handed over at once, as an error. A body longer than the longest sound's file
	 * (`SoundClips::LongestWavBytes`) is not taken to its end: the fetch stops where it passes that.
	 */
	[[nodiscard]] FFetch Fetch(int32 Port, FStringView Id, EPart Part, TFunction<void(FOutcome&&)> OnDone);
}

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
	 * The address of a sound on the loopback address; none where the ID is not one of 64 small hexadecimal digits, as a
	 * path or an address is not.
	 */
	TOptional<FString> AddressOf(int32 Port, FStringView Id, EPart Part);

	/**
	 * Fetches a sound and hands it over on the game thread, once.
	 */
	void Fetch(int32 Port, FStringView Id, EPart Part, TFunction<void(FOutcome&&)> OnDone);
}

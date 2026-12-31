#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "HallSound/FileFetch.h"
#include "HallSound/SoundClip.h"

/**
 * How the stage gets the voice of an announcement: as the files the Launcher
 * serves of it by its ID (`FileFetch`), played from memory and never an asset.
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
	 * The longest sound there may be, seconds.
	 */
	inline constexpr double LongestSeconds = 30.0;

	/**
	 * How long a sound may take to come, seconds: the Launcher answers once the voice has spoken it.
	 */
	inline constexpr float TimeoutSeconds = 20.0f;

	/**
	 * The address of a sound on the loopback address; none where the
	 * ID is none, as a path or an address is not (`FileFetch::AddressOf`).
	 */
	TOptional<FString> AddressOf(int32 Port, FStringView Id, EPart Part);

	/**
	 * Fetches a sound and hands it over on the game thread, once, for as long as what it returns is
	 * held. What cannot be asked for, does not come whole or is no sound is handed over as an error.
	 */
	[[nodiscard]] FileFetch::FFetch Fetch(int32 Port, FStringView Id, EPart Part, TFunction<void(FOutcome&&)> OnDone);
}

#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

/**
 * How the stage gets a file that is made while it runs: from who started it, the Launcher or the command line, which
 * serves files on the loopback address by an ID and tells the stage its port. Neither a file nor an address is ever
 * asked for by name, and what is fetched is held in memory, never written to the disk.
 */
namespace Perihelion::FileFetch
{
	/**
	 * What a fetch ends in: the bytes of the file, or why there are none.
	 */
	using FOutcome = TValueOrError<TArray<uint8>, FString>;

	/**
	 * The environment variable the port is handed over in.
	 */
	inline constexpr const TCHAR* PortVariable = TEXT("PERIHELION_FILES_PORT");

	/**
	 * Why there is no file where the stage was told no port.
	 */
	inline constexpr const TCHAR* NobodyServes = TEXT("Nobody serves files to this stage: it is started by the Launcher, or with a folder to serve.");

	/**
	 * The port a text names, as who serves the files writes it; none where it names no port.
	 */
	TOptional<int32> PortOf(const FString& Text);

	/**
	 * The port the files are served on; none where nobody told this stage of one.
	 */
	TOptional<int32> Port();

	/**
	 * The address of a file on the loopback address, by what stands before and after its ID in the path; none
	 * where the ID is not one of 64 small hexadecimal digits, as a path or an address is not.
	 */
	TOptional<FString> AddressOf(int32 Port, FStringView Before, FStringView Id, FStringView After);

	/**
	 * What bounds a fetch.
	 */
	struct FBounds
	{
		/**
		 * The most bytes the file may have. A longer one is not taken to its end: the fetch stops where it passes that.
		 */
		int32 MostBytes = 0;

		/**
		 * How long it may take to come, seconds.
		 */
		float TimeoutSeconds = 0.0f;

		/**
		 * Whether the first bytes of the file are all that is wanted of it: the fetch ends there and hands those
		 * over. Unset where the whole file is. It is asked on the thread that receives them, after each that came.
		 */
		TFunction<bool(TConstArrayView<uint8>)> IsEnough;
	};

	/**
	 * A file that is being fetched, held by who asked for it. What the fetch ends in is handed over only while this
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
		friend FFetch Fetch(const TOptional<FString>& Address, const FBounds& Bounds, TFunction<void(FOutcome&&)> OnDone);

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
	 * Fetches a file and hands its bytes over on the game thread, once, for as long as
	 * what it returns is held. What has no address is handed over at once, as an error.
	 * So is, once it ends, a file that did not come whole, where the whole was wanted.
	 */
	[[nodiscard]] FFetch Fetch(const TOptional<FString>& Address, const FBounds& Bounds, TFunction<void(FOutcome&&)> OnDone);
}

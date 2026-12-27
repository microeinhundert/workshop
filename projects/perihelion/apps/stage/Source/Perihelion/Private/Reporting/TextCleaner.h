#pragma once

#include "Containers/Array.h"
#include "Containers/UnrealString.h"
#include "Internationalization/Regex.h"

namespace Perihelion
{
	/**
	 * Takes out of a text what tells whose Mac it was written on: the folders the run knows become names of their own,
	 * every other home folder `~`, the names of the person and of the machine `<name>`, and an address of a network
	 * `<address>`, but for the Mac's own loopback one.
	 */
	class FTextCleaner
	{
	public:
		/**
		 * A folder, and what a text calls it once clean.
		 */
		struct FPlace
		{
			/**
			 * The folder's whole path, without a slash at its end.
			 */
			FString Folder;

			/**
			 * What stands in its place.
			 */
			FString Name;
		};

		/**
		 * A cleaner that knows the given folders, of which one may lie inside another, and the names of the person and
		 * the machine.
		 *
		 * A name with a letter outside ASCII is found wherever it stands, since many scripts put no space between
		 * words, and also without its accents. Any other is found as a word, with an s behind it, as in the genitive,
		 * or a number. One of two letters is found only in capitals and small letters as it is given, since it is a
		 * word of its own too often, and one of a single letter is left.
		 */
		FTextCleaner(TArray<FPlace> Places, const TArray<FString>& Names);

		/**
		 * A cleaner that knows this run's folders and whose Mac it runs on.
		 */
		static FTextCleaner OfThisMac();

		/**
		 * The text without any of it.
		 */
		FString Clean(const FString& Text) const;

	private:
		/**
		 * The folders, the longest first, so that one inside another is found before it.
		 */
		TArray<FPlace> Places;

		/**
		 * What finds the names.
		 */
		FRegexPattern Names;
	};
}

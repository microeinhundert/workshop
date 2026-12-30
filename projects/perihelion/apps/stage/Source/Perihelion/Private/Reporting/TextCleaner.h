#pragma once

#include "Containers/Array.h"
#include "Containers/UnrealString.h"
#include "Internationalization/Regex.h"

namespace Perihelion
{
	/**
	 * Takes out of a text what tells whose machine it was written on: the folders the run knows become
	 * names of their own, every other home folder `~`, the names of the person and of the machine
	 * `<name>`, and an address of a network `<address>`, but for the machine's own loopback one. The
	 * address of a page loses what follows its `?` or `#`, and a name and a password before its host.
	 */
	class FTextCleaner
	{
	public:
		/**
		 * A folder, or another text that is told letter by letter, and what stands in its place once a text is clean.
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
		 * A cleaner that knows the given folders, of which one may lie
		 * inside another, and the names of the person and the machine.
		 *
		 * A name with a letter outside ASCII is found wherever it stands, since many scripts put no space between
		 * words, and also without its accents. Any other is found as a word, with an s behind it, as in the genitive,
		 * or a number. One of two letters is found only in capitals and small letters as it is given, since it is a
		 * word of its own too often, and one of a single letter, or of signs alone, is left.
		 */
		FTextCleaner(TArray<FPlace> Places, const TArray<FString>& Names);

		/**
		 * A cleaner that knows this run's folders, whose machine it runs on, and the id of the
		 * yes it reports under, which becomes `<consent>` and is empty where there is none.
		 */
		static FTextCleaner OfThisMachine(const FString& Consent);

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

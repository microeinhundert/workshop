#pragma once

#include "Containers/Array.h"
#include "Containers/UnrealString.h"
#include "Misc/Optional.h"

#include "Reporting/TextCleaner.h"

class FJsonObject;

namespace Perihelion
{
	/**
	 * Takes out of a report, in the form Sentry takes it in, what may not leave the Mac: every text of it is cleaned
	 * (`FTextCleaner`), a file or a module keeps its name and loses its folder, and the fields that describe the person
	 * or the machine go, whatever they hold.
	 */
	class FSentryReportCleaner
	{
	public:
		/**
		 * A cleaner of reports that cleans their texts with the given one.
		 */
		explicit FSentryReportCleaner(FTextCleaner Texts);

		/**
		 * One event, log line, breadcrumb or trace, as JSON, without any of it. None where it cannot be read, so that
		 * whoever sends it drops it.
		 */
		TOptional<FString> Clean(const FString& Json) const;

		/**
		 * A report of a crash as its file holds it, with the event alone and that one cleaned: what is attached to it,
		 * such as a dump of the memory, is left out. None where the file holds no event that can be read.
		 */
		TOptional<TArray<uint8>> CleanEnvelope(const TArray<uint8>& Envelope) const;

	private:
		/**
		 * Cleans an object and all it holds in place.
		 */
		void CleanObject(FJsonObject& Object) const;

		/**
		 * What the texts are cleaned with.
		 */
		FTextCleaner Texts;
	};
}

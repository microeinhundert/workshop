#pragma once

#include "Containers/Array.h"
#include "Containers/UnrealString.h"
#include "Misc/Optional.h"

#include "Reporting/TextCleaner.h"

class FJsonObject;

namespace Perihelion
{
	/**
	 * Takes out of a report, in the form Sentry takes it in, what may not leave the machine: every text of
	 * it is cleaned (`FTextCleaner`), a file or a module keeps its name and loses its folder, and the
	 * fields that describe the person or the machine go, whatever they hold. What stands by itself in
	 * Sentry then says that it is the stage's, since the Launcher reports to the same project. The
	 * version and the environment it is filed under stay as they are, whatever the person is called.
	 */
	class FSentryReportCleaner
	{
	public:
		/**
		 * A cleaner of reports that cleans their texts with the given one.
		 */
		explicit FSentryReportCleaner(FTextCleaner Texts);

		/**
		 * A part of a report, such as a breadcrumb, as JSON, without any of
		 * it. None where it cannot be read, so that whoever sends it drops it.
		 */
		TOptional<FString> Clean(const FString& Json) const;

		/**
		 * An event or a trace, cleaned as a part is, with the tag `app`. An event also has the stage in what Sentry
		 * groups by, so that no fault of the Launcher's ever joins it.
		 */
		TOptional<FString> CleanEvent(const FString& Json) const;

		/**
		 * A line of the log, cleaned as a part is, with the attribute `app`.
		 */
		TOptional<FString> CleanLogLine(const FString& Json) const;

		/**
		 * A report of a crash as its file holds it, with the event alone and that one
		 * as `CleanEvent` leaves it: what is attached to it, such as a dump of the
		 * memory, is left out. None where the file holds no event that can be read.
		 */
		TOptional<TArray<uint8>> CleanEnvelope(const TArray<uint8>& Envelope) const;

	private:
		/**
		 * The header of a report as its file holds it, cleaned as a part is, but for the
		 * address it goes to, without which Sentry refuses it, and what it is filed under.
		 */
		TOptional<FString> CleanHeader(const FString& Json) const;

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

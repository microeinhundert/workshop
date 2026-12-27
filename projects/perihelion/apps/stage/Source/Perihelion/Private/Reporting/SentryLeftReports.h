#pragma once

#include "Containers/UnrealString.h"

namespace Perihelion
{
	class FSentryReportCleaner;
}

/**
 * The reports of crashes that earlier runs left on the disk. A run that crashes can clean nothing any more and another
 * program writes its report, so the report only lies there, and the next run cleans it and has it sent, or throws it
 * away.
 */
namespace Perihelion::SentryLeftReports
{
	/**
	 * The folder of this checkout or this Mac in which runs keep their reports until they are sent, those of each yes
	 * in a folder of its own.
	 */
	FString Folder();

	/**
	 * Throws away what lies in the folder of all reports but for those of one yes, named by its id, and gives that
	 * one's own folder. A yes without an id, as that of a run started by hand, has a folder too, always the same.
	 *
	 * A report of an earlier yes that comes to lie there later, as from a run that crashes after a no, lies in that
	 * yes's folder, so no run of a later one ever finds it.
	 */
	FString Claim(const FString& Folder, const FString& Consent);

	/**
	 * Throws away everything earlier runs left in a folder of reports, the folder with it.
	 */
	void Discard(const FString& Folder);

	/**
	 * Cleans the crashes left in a folder of reports and puts each where the next start of Sentry's SDK looks for what
	 * is still to be sent; one that cannot be cleaned is thrown away. How many it put there.
	 */
	int32 Queue(const FString& Folder, const FSentryReportCleaner& Cleaner);
}

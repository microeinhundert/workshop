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
	 * The folder of this checkout or this Mac in which a run keeps its reports until they are sent.
	 */
	FString Folder();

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

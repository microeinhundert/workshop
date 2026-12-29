#pragma once

#if WITH_PERIHELION_SENTRY

#include "HAL/CriticalSection.h"

#include "Reporting/LogSieve.h"
#include "Reporting/SentryReportCleaner.h"

#include <sentry.h>

namespace Perihelion
{
	/**
	 * What everything passes on its way into Sentry's SDK, on whichever thread it comes:
	 * each event, breadcrumb, line of the log and trace is cleaned, and what cannot be
	 * cleaned is dropped. A crash alone does not pass it (`SentryLeftReports`).
	 */
	class FSentryFilter
	{
	public:
		/**
		 * What kind of work the trace of the stage's start is, by Sentry's name for the start of a program.
		 */
		static constexpr const char* StartOperation = "app.start";

		/**
		 * A filter that cleans with the given cleaner.
		 */
		explicit FSentryFilter(FSentryReportCleaner Cleaner);

		/**
		 * Puts the filter into the options of the SDK, which keep its address: it has to outlive the SDK's run.
		 */
		void Bind(sentry_options_t& Options);

	private:
		/**
		 * One of the ways a cleaner cleans.
		 */
		using FCleaning = TOptional<FString> (FSentryReportCleaner::*)(const FString&) const;

		/**
		 * A value of the SDK's, cleaned in the given way; null where it cannot be. It takes the value over.
		 */
		sentry_value_t Cleaned(sentry_value_t Value, FCleaning Cleaning) const;

		/**
		 * A line of the log or a breadcrumb of a category, cleaned in the given
		 * way; null where the sieve leaves it out. It takes the value over.
		 */
		sentry_value_t Sifted(sentry_value_t Value, sentry_value_t Category, FLogSieve& Sieve, FCleaning Cleaning);

		/**
		 * What the reports are cleaned with.
		 */
		FSentryReportCleaner Cleaner;

		/**
		 * Which lines of the log are sent.
		 */
		FLogSieve Lines;

		/**
		 * Which lines of the log every later report carries as breadcrumbs.
		 */
		FLogSieve Breadcrumbs;

		/**
		 * Held while a sieve is asked, since any thread logs.
		 */
		FCriticalSection Lock;
	};
}

#endif

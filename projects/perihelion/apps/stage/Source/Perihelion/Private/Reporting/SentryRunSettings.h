#pragma once

#include "Containers/UnrealString.h"
#include "Misc/Optional.h"
#include "Templates/FunctionFwd.h"

namespace Perihelion
{
	/**
	 * Where in Sentry a run reports its faults, and as what, as whoever started it says in the environment:
	 * `SENTRY_DSN`, `SENTRY_CONSENT`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE`,
	 * `SENTRY_TRACE` and `SENTRY_BAGGAGE`
	 * (`projects/perihelion/docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md`).
	 */
	struct FSentryRunSettings
	{
		/**
		 * The address reports go to.
		 */
		FString Dsn;

		/**
		 * The id of the person's yes that the run reports under, in small letters;
		 * empty where it names none or no identifier, as a run started by hand.
		 */
		FString Consent;

		/**
		 * The environment reports are filed under.
		 */
		FString Environment;

		/**
		 * The version reports are filed under.
		 */
		FString Release;

		/**
		 * The share of starts whose trace is sent, 0 to 1.
		 */
		double TracesSampleRate = 0.0;

		/**
		 * The trace the start goes on with, `<trace>-<span>` with the sampling
		 * decision after it where one was made; empty for a trace of the start's own.
		 */
		FString Trace;

		/**
		 * What travels with that trace; empty where the trace is.
		 */
		FString Baggage;

		/**
		 * The settings of an environment whose variables are read by name, an unset one
		 * as an empty text. None where it names no address, so the run reports nothing.
		 */
		static TOptional<FSentryRunSettings> Read(const TFunctionRef<FString(const TCHAR*)>& Variable);
	};
}

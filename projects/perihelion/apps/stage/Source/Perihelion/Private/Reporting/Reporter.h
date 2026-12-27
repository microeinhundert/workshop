#pragma once

#include "Templates/UniquePtr.h"

class FSubsystemCollectionBase;

namespace Perihelion
{
	class FStartTimeline;
	struct FStageMoment;

	/**
	 * What reports a run's faults for as long as it lives: crashes, failed checks and ensures, hangs, and the warnings
	 * and errors of the log it takes by itself. Nothing else of the stage knows whom it reports to.
	 */
	class IReporter
	{
	public:
		/**
		 * Sends what is still to be sent and stops reporting.
		 */
		virtual ~IReporter() = default;

		/**
		 * Sends the trace of a start that is over.
		 */
		virtual void ReportStart(const FStartTimeline& Timeline) = 0;

		/**
		 * Has every later report say what the stage showed.
		 */
		virtual void SetMoment(const FStageMoment& Moment) = 0;

		/**
		 * Starts reporting where whoever started the run asked for it, what earlier runs left to send included; where
		 * nobody did, throws that away. Null where the run reports nothing: because nobody asked, because the build
		 * holds nothing to report with, or because that did not start. The collection is that of the engine's
		 * subsystems, which is being filled.
		 */
		static TUniquePtr<IReporter> Start(FSubsystemCollectionBase& Collection);
	};
}

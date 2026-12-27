#include "Reporting/SentryFilter.h"

#if WITH_PERIHELION_SENTRY

#include "Containers/StringConv.h"
#include "HAL/PlatformTime.h"
#include "Misc/ScopeLock.h"

namespace Perihelion
{
	FSentryFilter::FSentryFilter(FSentryReportCleaner Cleaner) : Cleaner(MoveTemp(Cleaner))
	{
	}

	sentry_value_t FSentryFilter::Cleaned(const sentry_value_t Value, const FCleaning Cleaning) const
	{
		char* const Json = sentry_value_to_json(Value);
		const TOptional<FString> Report = Json ? (Cleaner.*Cleaning)(UTF8_TO_TCHAR(Json)) : TOptional<FString>();
		sentry_free(Json);
		sentry_value_decref(Value);

		if (!Report.IsSet())
		{
			return sentry_value_new_null();
		}

		const FTCHARToUTF8 Text(*Report.GetValue());

		return sentry_value_from_json(Text.Get(), Text.Length());
	}

	sentry_value_t FSentryFilter::Sifted(const sentry_value_t Value, const sentry_value_t Category, FLogSieve& Sieve, const FCleaning Cleaning)
	{
		const FString Name = UTF8_TO_TCHAR(sentry_value_as_string(Category));
		bool bIsTaken = false;

		{
			const FScopeLock Held(&Lock);
			bIsTaken = Sieve.Takes(Name, FPlatformTime::Seconds());
		}

		if (!bIsTaken)
		{
			sentry_value_decref(Value);

			return sentry_value_new_null();
		}

		return Cleaned(Value, Cleaning);
	}

	void FSentryFilter::Bind(sentry_options_t& Options)
	{
		sentry_options_set_before_send(&Options, [](const sentry_value_t Event, sentry_hint_t*, void* const Filter) {
			return static_cast<const FSentryFilter*>(Filter)->Cleaned(Event, &FSentryReportCleaner::CleanEvent);
		}, this);

		sentry_options_set_before_transaction(&Options, [](const sentry_value_t Transaction, void* const Filter) {
			// The start is the only trace, and one that goes on with the Launcher's gets no operation from the
			// plugin.
			const sentry_value_t Trace = sentry_value_get_by_key(sentry_value_get_by_key(Transaction, "contexts"), "trace");
			sentry_value_set_by_key(Trace, "op", sentry_value_new_string(StartOperation));

			return static_cast<const FSentryFilter*>(Filter)->Cleaned(Transaction, &FSentryReportCleaner::CleanEvent);
		}, this);

		sentry_options_set_before_send_log(&Options, [](const sentry_value_t Line, void* const Filter) {
			FSentryFilter& Self = *static_cast<FSentryFilter*>(Filter);
			const sentry_value_t Attributes = sentry_value_get_by_key(Line, "attributes");
			const sentry_value_t Category = sentry_value_get_by_key(sentry_value_get_by_key(Attributes, "category"), "value");

			return Self.Sifted(Line, Category, Self.Lines, &FSentryReportCleaner::CleanLogLine);
		}, this);

		sentry_options_set_before_breadcrumb(&Options, [](const sentry_value_t Breadcrumb, void* const Filter) {
			FSentryFilter& Self = *static_cast<FSentryFilter*>(Filter);

			return Self.Sifted(Breadcrumb, sentry_value_get_by_key(Breadcrumb, "category"), Self.Breadcrumbs, &FSentryReportCleaner::Clean);
		}, this);
	}
}

#endif

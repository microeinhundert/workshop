#include "Reporting/SentryRunSettings.h"

#include "Internationalization/Regex.h"
#include "Misc/CString.h"
#include "Misc/Guid.h"
#include "Templates/Function.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The environment of a run that names none.
		 */
		constexpr const TCHAR* DefaultEnvironment = TEXT("development");

		/**
		 * The version of a run that names none, which a build from the sources has not.
		 */
		constexpr const TCHAR* DefaultRelease = TEXT("perihelion-stage@development");

		/**
		 * The share of starts whose trace a text asks for; none where it is no number from 0 to 1.
		 */
		double SampleRateOf(const FString& Text)
		{
			const double Rate = Text.IsNumeric() ? FCString::Atod(*Text) : 0.0;

			return Rate >= 0.0 && Rate <= 1.0 ? Rate : 0.0;
		}

		/**
		 * The identifier a text holds, in small letters; empty where it holds none, so that no other text ever names a
		 * folder.
		 */
		FString ConsentOf(const FString& Text)
		{
			FGuid Identifier;

			return FGuid::ParseExact(Text, EGuidFormats::DigitsWithHyphens, Identifier) ? Identifier.ToString(EGuidFormats::DigitsWithHyphensLower) : FString();
		}

		/**
		 * Whether a text names a trace and a span of it, neither all zeros, as the header `sentry-trace` does.
		 */
		bool IsTrace(const FString& Text)
		{
			static const FRegexPattern Pattern(TEXT("^(?!0{32})[0-9a-f]{32}-(?!0{16})[0-9a-f]{16}(-[01])?$"));

			return FRegexMatcher(Pattern, Text).FindNext();
		}
	}

	TOptional<FSentryRunSettings> FSentryRunSettings::Read(const TFunctionRef<FString(const TCHAR*)>& Variable)
	{
		FSentryRunSettings Settings;
		Settings.Dsn = Variable(TEXT("SENTRY_DSN")).TrimStartAndEnd();

		if (Settings.Dsn.IsEmpty())
		{
			return {};
		}

		const FString Environment = Variable(TEXT("SENTRY_ENVIRONMENT")).TrimStartAndEnd();
		const FString Release = Variable(TEXT("SENTRY_RELEASE")).TrimStartAndEnd();
		const FString Trace = Variable(TEXT("SENTRY_TRACE")).TrimStartAndEnd();

		Settings.Consent = ConsentOf(Variable(TEXT("SENTRY_CONSENT")).TrimStartAndEnd());
		Settings.Environment = Environment.IsEmpty() ? DefaultEnvironment : Environment;
		Settings.Release = Release.IsEmpty() ? DefaultRelease : Release;
		Settings.TracesSampleRate = SampleRateOf(Variable(TEXT("SENTRY_TRACES_SAMPLE_RATE")).TrimStartAndEnd());

		if (IsTrace(Trace))
		{
			Settings.Trace = Trace;
			Settings.Baggage = Variable(TEXT("SENTRY_BAGGAGE")).TrimStartAndEnd();
		}

		return Settings;
	}
}

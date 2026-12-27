#include "Misc/AutomationTest.h"

#include "Containers/Map.h"

#include "Reporting/SentryRunSettings.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a run is told of its reports by the environment it is started in.
 */
BEGIN_DEFINE_SPEC(FSentryRunSettingsSpec, "Perihelion.SentryRunSettings", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The variables of the environment a test reads, by name.
 */
TMap<FString, FString> Environment;

/**
 * The settings that environment holds.
 */
TOptional<Perihelion::FSentryRunSettings> Read() const;
END_DEFINE_SPEC(FSentryRunSettingsSpec)

TOptional<Perihelion::FSentryRunSettings> FSentryRunSettingsSpec::Read() const
{
	return Perihelion::FSentryRunSettings::Read([this](const TCHAR* const Name) {
		return Environment.FindRef(Name);
	});
}

void FSentryRunSettingsSpec::Define()
{
	BeforeEach([this]() {
		Environment = {{TEXT("SENTRY_DSN"), TEXT("http://public@127.0.0.1:9000/1")}};
	});

	It(TEXT("reports nothing where no address is set, or an empty one, whatever else is"), [this]() {
		Environment = {{TEXT("SENTRY_RELEASE"), TEXT("perihelion-stage@1.0.0")}};
		TestFalse(TEXT("Without an address"), Read().IsSet());

		Environment.Add(TEXT("SENTRY_DSN"), TEXT("  "));
		TestFalse(TEXT("With an empty address"), Read().IsSet());
	});

	It(TEXT("takes the environment and the version it is given, and its own where it is given none"), [this]() {
		const TOptional<Perihelion::FSentryRunSettings> Own = Read();
		Environment.Add(TEXT("SENTRY_ENVIRONMENT"), TEXT("production"));
		Environment.Add(TEXT("SENTRY_RELEASE"), TEXT("perihelion-stage@1.0.0"));
		const TOptional<Perihelion::FSentryRunSettings> Given = Read();

		if (TestTrue(TEXT("Both are read"), Own.IsSet() && Given.IsSet()))
		{
			TestEqual(TEXT("Its own environment"), Own->Environment, TEXT("development"));
			TestEqual(TEXT("Its own version"), Own->Release, TEXT("perihelion-stage@development"));
			TestEqual(TEXT("The environment"), Given->Environment, TEXT("production"));
			TestEqual(TEXT("The version"), Given->Release, TEXT("perihelion-stage@1.0.0"));
		}
	});

	It(TEXT("reports under the yes it is given, and under none where that is missing or no identifier"), [this]() {
		const TMap<FString, FString> Consents{{TEXT("5f0c3b9e-1d2a-4c6b-8e7f-0123456789ab"), TEXT("5f0c3b9e-1d2a-4c6b-8e7f-0123456789ab")}, {TEXT(" 5F0C3B9E-1D2A-4C6B-8E7F-0123456789AB "), TEXT("5f0c3b9e-1d2a-4c6b-8e7f-0123456789ab")}, {TEXT(""), TEXT("")},
			{TEXT("yes"), TEXT("")}, {TEXT(".."), TEXT("")}, {TEXT("../../5f0c3b9e-1d2a-4c6b-8e7f-0123456789ab"), TEXT("")}};

		for (const auto& [Text, Consent] : Consents)
		{
			Environment.Add(TEXT("SENTRY_CONSENT"), Text);
			const TOptional<Perihelion::FSentryRunSettings> Settings = Read();
			TestEqual(FString::Printf(TEXT("The yes of '%s'"), *Text), Settings.IsSet() ? Settings->Consent : TEXT("unread"), Consent);
		}
	});

	It(TEXT("traces the share of starts it is given, and none where that is missing or no share"), [this]() {
		const TMap<FString, double> Rates{{TEXT(""), 0.0}, {TEXT("0"), 0.0}, {TEXT("0.25"), 0.25}, {TEXT("1"), 1.0}, {TEXT("1.5"), 0.0}, {TEXT("-0.5"), 0.0}, {TEXT("all"), 0.0}, {TEXT("nan"), 0.0}, {TEXT("0.5x"), 0.0}};

		for (const auto& [Text, Rate] : Rates)
		{
			Environment.Add(TEXT("SENTRY_TRACES_SAMPLE_RATE"), Text);
			const TOptional<Perihelion::FSentryRunSettings> Settings = Read();
			TestEqual(FString::Printf(TEXT("The share of '%s'"), *Text), Settings.IsSet() ? Settings->TracesSampleRate : -1.0, Rate);
		}
	});

	It(TEXT("goes on with a trace and what travels with it"), [this]() {
		for (const TCHAR* const Trace : {TEXT("0123456789abcdef0123456789abcdef-0123456789abcdef-1"), TEXT("0123456789abcdef0123456789abcdef-0123456789abcdef-0"), TEXT("0123456789abcdef0123456789abcdef-0123456789abcdef")})
		{
			Environment.Add(TEXT("SENTRY_TRACE"), Trace);
			Environment.Add(TEXT("SENTRY_BAGGAGE"), TEXT("sentry-environment=production"));
			const TOptional<Perihelion::FSentryRunSettings> Settings = Read();

			if (TestTrue(TEXT("It is read"), Settings.IsSet()))
			{
				TestEqual(TEXT("The trace"), Settings->Trace, Trace);
				TestEqual(TEXT("What travels with it"), Settings->Baggage, TEXT("sentry-environment=production"));
			}
		}
	});

	It(TEXT("starts a trace of its own where the one it is given is malformed, and leaves what travels with it"), [this]() {
		const TArray<FString> Malformed{TEXT("yes"), TEXT("0123456789abcdef-0123456789abcdef-1"), TEXT("0123456789ABCDEF0123456789ABCDEF-0123456789abcdef-1"), TEXT("0123456789abcdef0123456789abcdef-0123456789abcdef-2"),
			TEXT("00000000000000000000000000000000-0123456789abcdef-1"), TEXT("0123456789abcdef0123456789abcdef-0000000000000000-1"), TEXT("0123456789abcdef0123456789abcdef-0123456789abcdef-1\nmore")};

		for (const FString& Trace : Malformed)
		{
			Environment.Add(TEXT("SENTRY_TRACE"), Trace);
			Environment.Add(TEXT("SENTRY_BAGGAGE"), TEXT("sentry-environment=production"));
			const TOptional<Perihelion::FSentryRunSettings> Settings = Read();
			TestTrue(FString::Printf(TEXT("'%s' is left"), *Trace), Settings.IsSet() && Settings->Trace.IsEmpty() && Settings->Baggage.IsEmpty());
		}
	});
}

#endif

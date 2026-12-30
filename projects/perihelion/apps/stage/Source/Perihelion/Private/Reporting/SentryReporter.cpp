#include "Reporting/Reporter.h"

#include "HAL/PlatformMisc.h"
#include "Logging/StructuredLog.h"
#include "Subsystems/SubsystemCollection.h"

#include "Reporting/SentryLeftReports.h"
#include "Reporting/SentryReportCleaner.h"
#include "Reporting/SentryRunSettings.h"
#include "Reporting/TextCleaner.h"

#if WITH_PERIHELION_SENTRY

#include "HAL/PlatformTime.h"
#include "Misc/DateTime.h"
#include "SentryModule.h"
#include "SentrySettings.h"
#include "SentrySpan.h"
#include "SentrySubsystem.h"
#include "SentryTransaction.h"
#include "SentryTransactionContext.h"
#include "UObject/Class.h"
#include "UObject/StrongObjectPtr.h"

#include "Reporting/SentryFilter.h"
#include "Reporting/StartTimeline.h"
#include "StageMoment.h"

#include <sentry.h>

namespace Perihelion
{
	namespace
	{
		/**
		 * The program that takes a crash from Sentry's daemon, in place of the daemon sending it: it does nothing, so
		 * the report stays on the disk, uncleaned, until the next start (`SentryLeftReports`).
		 */
		constexpr const char* CrashTaker = "/usr/bin/true";

		/**
		 * After how many seconds without a frame the game counts as hung.
		 */
		constexpr float HangSeconds = 5.0f;

		/**
		 * How many milliseconds a run that ends waits for its last reports to be sent.
		 */
		constexpr int32 FarewellMilliseconds = 2000;

		/**
		 * The name of the start's trace.
		 */
		constexpr const TCHAR* StartName = TEXT("Stage start");

		/**
		 * Sets up Sentry's plugin: what it collects by itself, and that
		 * it collects none of what tells of the person or the machine.
		 */
		void Configure(USentrySettings& Plugin, const FSentryRunSettings& Settings)
		{
			Plugin.Dsn = Settings.Dsn;
			Plugin.Environment = Settings.Environment;
			Plugin.OverrideReleaseName = true;
			Plugin.Release = Settings.Release;
			Plugin.Debug = false;

			// A crash is sent with its stacks and no part of the memory.
			Plugin.CrashReportingMode = ESentryCrashReportingMode::NativeStackwalking;
			Plugin.EnableAutoLogAttachment = false;
			Plugin.AttachScreenshot = false;
			Plugin.AttachGpuDump = false;
			Plugin.AttachSessionReplay = false;
			Plugin.AttachGameState = false;
			Plugin.SendDefaultPii = false;
			Plugin.EnableAutoSessionTracking = false;
			Plugin.EnableMetrics = false;
			// It would hand what Sentry holds on to the engine's own crash reporter, which sends to Epic.
			Plugin.EnableCrashReporterContextPropagation = false;
			// The plugin's own program that asks a person about a crash.
			Plugin.EnableExternalCrashReporter = false;

			Plugin.EnableHangTracking = true;
			Plugin.UseNativeHangTracking = true;
			Plugin.HangTimeoutDuration = HangSeconds;

			Plugin.EnableStructuredLogging = true;
			Plugin.StructuredLoggingLevels.bOnFatalLog = true;
			Plugin.StructuredLoggingLevels.bOnErrorLog = true;
			Plugin.StructuredLoggingLevels.bOnWarningLog = true;
			Plugin.StructuredLoggingLevels.bOnInfoLog = false;
			Plugin.StructuredLoggingLevels.bOnDebugLog = false;
			Plugin.bSendBreadcrumbsWithStructuredLogging = true;
			Plugin.AutomaticBreadcrumbsForLogs.bOnFatalLog = true;
			Plugin.AutomaticBreadcrumbsForLogs.bOnErrorLog = true;
			Plugin.AutomaticBreadcrumbsForLogs.bOnWarningLog = true;
			Plugin.AutomaticBreadcrumbsForLogs.bOnInfoLog = false;
			Plugin.AutomaticBreadcrumbsForLogs.bOnDebugLog = false;

			Plugin.EnableTracing = Settings.TracesSampleRate > 0.0;
			Plugin.SamplingType = ESentryTracesSamplingType::UniformSampleRate;
			Plugin.TracesSampleRate = static_cast<float>(Settings.TracesSampleRate);
			Plugin.ShutdownTimeout = FarewellMilliseconds;
		}

		/**
		 * Reports to Sentry through its plugin for Unreal, whose backend is Sentry's C++ SDK.
		 */
		class FSentryReporter final : public IReporter
		{
		public:
			/**
			 * Starts the plugin with the settings, the folder and the filter.
			 */
			FSentryReporter(USentrySubsystem& Sentry, const FSentryRunSettings& Settings, const FString& Folder, const FSentryReportCleaner& Cleaner) : Sentry(&Sentry), Settings(Settings), Filter(Cleaner)
			{
				FSentryModule::OnNativeOptions = [this, Folder](sentry_options_t* const Options) {
					sentry_options_set_database_path(Options, TCHAR_TO_UTF8(*Folder));
					sentry_options_set_external_crash_reporter_path(Options, CrashTaker);
					Filter.Bind(*Options);
				};
				Sentry.InitializeWithSettings(FConfigureSettingsNativeDelegate::CreateLambda([&Settings](USentrySettings* const Plugin) {
					Configure(*Plugin, Settings);
				}));
				FSentryModule::OnNativeOptions = nullptr;
			}

			UE_NONCOPYABLE(FSentryReporter);

			/**
			 * Closes the plugin before the filter it uses goes.
			 */
			~FSentryReporter() override
			{
				if (Sentry.IsValid())
				{
					Sentry->Close();
				}
			}

			/**
			 * Whether Sentry started.
			 */
			bool IsRunning() const
			{
				return Sentry->IsEnabled();
			}

			/**
			 * Sends the start as a transaction with a span for each part, all with the times they really had.
			 */
			void ReportStart(const FStartTimeline& Timeline) override
			{
				const TArray<FStartPart> Parts = Timeline.Parts();

				if (Settings.TracesSampleRate <= 0.0 || Parts.IsEmpty())
				{
					return;
				}

				const double Offset = FDateTime::UtcNow().ToUnixTimestampDecimal() - FPlatformTime::Seconds();

				/**
				 * A moment of the engine's clock, which counts from an arbitrary
				 * one, as a trace counts it: in microseconds from 1970.
				 */
				const auto Microseconds = [Offset](const double Seconds) {
					return static_cast<int64>((Seconds + Offset) * 1'000'000.0);
				};
				USentryTransactionContext* Context = nullptr;

				if (Settings.Trace.IsEmpty())
				{
					Context = NewObject<USentryTransactionContext>();
					Context->Initialize(StartName, FSentryFilter::StartOperation);
				}
				else
				{
					Context = Sentry->ContinueTrace(Settings.Trace, {Settings.Baggage});
				}

				USentryTransaction* const Start = Context ? Sentry->StartTransactionWithContextAndTimestamp(Context, Microseconds(Parts[0].Beginning)) : nullptr;

				if (!Start)
				{
					return;
				}

				Start->SetName(StartName);

				for (const FStartPart& Part : Parts)
				{
					if (USentrySpan* const Span = Start->StartChildSpanWithTimestamp(Part.Operation, Part.Description, Microseconds(Part.Beginning)))
					{
						Span->FinishWithTimestamp(Microseconds(Part.End));
					}
				}

				Start->FinishWithTimestamp(Microseconds(Parts.Last().End));
			}

			/**
			 * Keeps the moment as the context `stage` of every later report.
			 */
			void SetMoment(const FStageMoment& Moment) override
			{
				Sentry->SetContext(TEXT("stage"), {
													  {TEXT("api_version"), Moment.ApiVersion},
													  {TEXT("act"), Moment.Act},
													  {TEXT("view"), StaticEnum<EPerihelionView>()->GetNameStringByValue(static_cast<int64>(Moment.View))},
													  {TEXT("seconds"), static_cast<float>(Moment.Seconds)},
												  });
			}

		private:
			/**
			 * The plugin's subsystem.
			 */
			TWeakObjectPtr<USentrySubsystem> Sentry;

			/**
			 * What the run was told of its reports.
			 */
			FSentryRunSettings Settings;

			/**
			 * What everything passes on its way into the SDK.
			 */
			FSentryFilter Filter;
		};

		/**
		 * Starts the plugin; null where it does not run.
		 */
		TUniquePtr<IReporter> StartPlugin(const FSentryRunSettings& Settings, const FString& Folder, const FSentryReportCleaner& Cleaner, FSubsystemCollectionBase& Collection)
		{
			USentrySubsystem* const Sentry = Cast<USentrySubsystem>(Collection.InitializeDependency(USentrySubsystem::StaticClass()));

			if (!Sentry)
			{
				return nullptr;
			}

			TUniquePtr<FSentryReporter> Reporter = MakeUnique<FSentryReporter>(*Sentry, Settings, Folder, Cleaner);

			if (!Reporter->IsRunning())
			{
				return nullptr;
			}

			return Reporter;
		}
	}
}

#else

namespace Perihelion
{
	namespace
	{
		/**
		 * A build without the plugin has none to start.
		 */
		TUniquePtr<IReporter> StartPlugin(const FSentryRunSettings& /*Settings*/, const FString& /*Folder*/, const FSentryReportCleaner& /*Cleaner*/, FSubsystemCollectionBase& /*Collection*/)
		{
			return nullptr;
		}
	}
}

#endif

namespace Perihelion
{
	namespace
	{
		/**
		 * The log of what a run does about reporting to Sentry.
		 */
		DEFINE_LOG_CATEGORY_STATIC(LogPerihelionSentry, Log, All);
	}

	TUniquePtr<IReporter> IReporter::Start(FSubsystemCollectionBase& Collection)
	{
		const FString All = SentryLeftReports::Folder();
		const TOptional<FSentryRunSettings> Settings = FSentryRunSettings::Read([](const TCHAR* const Name) {
			return FPlatformMisc::GetEnvironmentVariable(Name);
		});

		if (!Settings.IsSet())
		{
			SentryLeftReports::Discard(All);

			return nullptr;
		}

		const FString Folder = SentryLeftReports::Claim(All, Settings->Consent);
		const FSentryReportCleaner Cleaner(FTextCleaner::OfThisMachine(Settings->Consent));
		const int32 Left = SentryLeftReports::Queue(Folder, Cleaner);
		TUniquePtr<IReporter> Reporter = StartPlugin(Settings.GetValue(), Folder, Cleaner, Collection);

		if (Reporter)
		{
			UE_LOGFMT(LogPerihelionSentry, Log, "This run reports its faults to Sentry, and {Left} crashes of earlier ones.", Left);
		}
		else
		{
			UE_LOGFMT(LogPerihelionSentry, Warning, "This run reports no faults: Sentry did not start, or the build has none.");
		}

		return Reporter;
	}
}

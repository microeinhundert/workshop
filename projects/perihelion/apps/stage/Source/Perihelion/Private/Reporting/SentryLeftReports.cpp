#include "Reporting/SentryLeftReports.h"

#include "HAL/FileManager.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "Misc/Guid.h"
#include "Misc/Paths.h"

#include "Reporting/SentryReportCleaner.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The folder of the reports of runs that name no yes, which is no identifier and so none of a yes.
		 */
		constexpr const TCHAR* FolderByHand = TEXT("by-hand");
	}

	FString SentryLeftReports::Folder()
	{
		return FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("Sentry")));
	}

	FString SentryLeftReports::Claim(const FString& Folder, const FString& Consent)
	{
		const FString Own = Consent.IsEmpty() ? FolderByHand : Consent;
		IFileManager& Files = IFileManager::Get();
		TArray<FString> Names;
		Files.FindFiles(Names, *FPaths::Combine(Folder, TEXT("*")), true, false);

		for (const FString& Name : Names)
		{
			Files.Delete(*FPaths::Combine(Folder, Name), false, true, true);
		}

		Names.Reset();
		Files.FindFiles(Names, *FPaths::Combine(Folder, TEXT("*")), false, true);

		for (const FString& Name : Names)
		{
			if (Name != Own)
			{
				Discard(FPaths::Combine(Folder, Name));
			}
		}

		return FPaths::Combine(Folder, Own);
	}

	void SentryLeftReports::Discard(const FString& Folder)
	{
		IFileManager& Files = IFileManager::Get();

		if (Files.DirectoryExists(*Folder))
		{
			Files.DeleteDirectory(*Folder, false, true);
		}
	}

	int32 SentryLeftReports::Queue(const FString& Folder, const FSentryReportCleaner& Cleaner)
	{
		// The folder in which the SDK leaves a crash for the program that takes it, and the one it sends from.
		const FString Left = FPaths::Combine(Folder, TEXT("external"));
		const FString Waiting = FPaths::Combine(Folder, TEXT("cache"));
		IFileManager& Files = IFileManager::Get();
		TArray<FString> Names;
		Files.FindFiles(Names, *FPaths::Combine(Left, TEXT("*.envelope")), true, false);
		int32 Queued = 0;

		for (const FString& Name : Names)
		{
			const FString Path = FPaths::Combine(Left, Name);
			TArray<uint8> Envelope;

			// It is off the disk before it is read, so that a report that ends this start does not end the next one
			// too.
			if (FFileHelper::LoadFileToArray(Envelope, *Path) && Files.Delete(*Path, false, true, true))
			{
				if (const TOptional<TArray<uint8>> Cleaned = Cleaner.CleanEnvelope(Envelope))
				{
					// The SDK's own name of a report it could not send yet: when, how often it has tried, and which.
					const int64 Milliseconds = static_cast<int64>(FDateTime::UtcNow().ToUnixTimestampDecimal() * 1000.0);
					const FString Queue = FString::Printf(TEXT("%lld-00-%s.envelope"), Milliseconds, *FGuid::NewGuid().ToString(EGuidFormats::DigitsWithHyphensLower));
					Queued += FFileHelper::SaveArrayToFile(Cleaned.GetValue(), *FPaths::Combine(Waiting, Queue)) ? 1 : 0;
				}
			}
		}

		Discard(Left);

		return Queued;
	}
}

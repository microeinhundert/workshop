#include "Misc/AutomationTest.h"

#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

#include "Reporting/SentryLeftReports.h"
#include "Reporting/SentryReportCleaner.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What becomes of the crashes an earlier run left on the disk. The folder is the spec's own.
 */
BEGIN_DEFINE_SPEC(FSentryLeftReportsSpec, "Perihelion.SentryLeftReports", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The folder of reports.
 */
FString Folder;

/**
 * The names of the files in a folder within it.
 */
TArray<FString> FilesIn(const TCHAR* Name) const;
END_DEFINE_SPEC(FSentryLeftReportsSpec)

TArray<FString> FSentryLeftReportsSpec::FilesIn(const TCHAR* const Name) const
{
	TArray<FString> Files;
	IFileManager::Get().FindFiles(Files, *(Folder / Name / TEXT("*")), true, false);

	return Files;
}

void FSentryLeftReportsSpec::Define()
{
	using namespace Perihelion;

	/**
	 * A cleaner of the reports of one person's Mac.
	 */
	const auto Cleaner = []() {
		return FSentryReportCleaner(FTextCleaner({}, {TEXT("ada")}));
	};

	BeforeEach([this]() {
		Folder = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("SentryLeftReportsSpec"));
		IFileManager::Get().DeleteDirectory(*Folder, false, true);
	});

	AfterEach([this]() {
		IFileManager::Get().DeleteDirectory(*Folder, false, true);
	});

	It(TEXT("puts a crash, cleaned, where the next start sends from, under a name Sentry's SDK takes"), [this, Cleaner]() {
		FFileHelper::SaveStringToFile(TEXT("{}\n{\"type\":\"event\"}\n{\"message\":\"for ada\"}\n"), *(Folder / TEXT("external/0f2c.envelope")));
		TestEqual(TEXT("Crashes"), SentryLeftReports::Queue(Folder, Cleaner()), 1);
		const TArray<FString> Waiting = FilesIn(TEXT("cache"));

		if (TestEqual(TEXT("Waiting"), Waiting.Num(), 1))
		{
			FString Envelope;
			FFileHelper::LoadFileToString(Envelope, *(Folder / TEXT("cache") / Waiting[0]));
			// Milliseconds of 13 digits, no attempt yet and an identifier of 36 characters.
			TestTrue(TEXT("Its name"), Waiting[0].Len() == 62 && Waiting[0].MatchesWildcard(TEXT("*-00-*-*-*-*-*.envelope")));
			TestTrue(TEXT("Its text"), Envelope.Contains(TEXT("for <name>")) && !Envelope.Contains(TEXT("ada")));
		}

		TestFalse(TEXT("The uncleaned one is gone"), IFileManager::Get().DirectoryExists(*(Folder / TEXT("external"))));
	});

	It(TEXT("throws away a crash it cannot clean"), [this, Cleaner]() {
		FFileHelper::SaveStringToFile(TEXT("for ada"), *(Folder / TEXT("external/0f2c.envelope")));
		TestEqual(TEXT("Crashes"), SentryLeftReports::Queue(Folder, Cleaner()), 0);
		TestEqual(TEXT("Waiting"), FilesIn(TEXT("cache")).Num(), 0);
		TestFalse(TEXT("It is gone"), IFileManager::Get().DirectoryExists(*(Folder / TEXT("external"))));
	});

	It(TEXT("throws away a crash whose file ends behind a header, and still takes the one after it"), [this, Cleaner]() {
		FFileHelper::SaveStringToFile(TEXT("{}\n{\"type\":\"event\",\"length\":900}"), *(Folder / TEXT("external/1.envelope")));
		FFileHelper::SaveStringToFile(TEXT("{}\n{\"type\":\"event\"}"), *(Folder / TEXT("external/2.envelope")));
		FFileHelper::SaveStringToFile(TEXT("{}\n{\"type\":\"event\"}\n{}\n"), *(Folder / TEXT("external/3.envelope")));
		TestEqual(TEXT("Crashes"), SentryLeftReports::Queue(Folder, Cleaner()), 1);
		TestEqual(TEXT("Waiting"), FilesIn(TEXT("cache")).Num(), 1);
		TestFalse(TEXT("All are gone"), IFileManager::Get().DirectoryExists(*(Folder / TEXT("external"))));
	});

	It(TEXT("throws away everything where a run may report nothing"), [this]() {
		FFileHelper::SaveStringToFile(TEXT("{}"), *(Folder / TEXT("external/0f2c.envelope")));
		FFileHelper::SaveStringToFile(TEXT("{}"), *(Folder / TEXT("cache/1.envelope")));
		SentryLeftReports::Discard(Folder);
		TestFalse(TEXT("The folder is gone"), IFileManager::Get().DirectoryExists(*Folder));

		SentryLeftReports::Discard(Folder);
		TestFalse(TEXT("A folder that was never there"), IFileManager::Get().DirectoryExists(*Folder));
	});
}

#endif

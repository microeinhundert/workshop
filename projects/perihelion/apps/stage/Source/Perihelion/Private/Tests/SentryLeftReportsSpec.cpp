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
 * The id of a yes.
 */
const FString First = TEXT("5f0c3b9e-1d2a-4c6b-8e7f-0123456789ab");

/**
 * The id of a later one.
 */
const FString Second = TEXT("0a1b2c3d-4e5f-4a6b-9c8d-ba9876543210");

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

	It(TEXT("keeps the reports of the yes a run reports under, in that one's own folder"), [this]() {
		const FString Own = SentryLeftReports::Claim(Folder, First);
		FFileHelper::SaveStringToFile(TEXT("{}"), *(Own / TEXT("external/1.envelope")));
		TestEqual(TEXT("The same folder again"), SentryLeftReports::Claim(Folder, First), Own);
		TestTrue(TEXT("The report is there"), IFileManager::Get().FileExists(*(Own / TEXT("external/1.envelope"))));
		TestTrue(TEXT("The folder lies among all reports"), Own.StartsWith(Folder / TEXT("")));
	});

	It(TEXT("throws away the reports of every other yes, and those that lie under none"), [this]() {
		const FString Own = SentryLeftReports::Claim(Folder, First);
		FFileHelper::SaveStringToFile(TEXT("{}"), *(Own / TEXT("external/1.envelope")));
		FFileHelper::SaveStringToFile(TEXT("{}"), *(Folder / TEXT("external/2.envelope")));
		FFileHelper::SaveStringToFile(TEXT("{}"), *(Folder / TEXT("last_crash")));
		const FString Later = SentryLeftReports::Claim(Folder, Second);
		TestNotEqual(TEXT("Another folder"), Later, Own);
		TArray<FString> Left;
		IFileManager::Get().FindFilesRecursive(Left, *Folder, TEXT("*"), true, false);
		TestEqual(TEXT("Files"), Left.Num(), 0);
	});

	It(TEXT("leaves out of a later yes what a run of an earlier one reports after it"), [this, Cleaner]() {
		const FString Earlier = SentryLeftReports::Claim(Folder, First);
		const FString Later = SentryLeftReports::Claim(Folder, Second);
		FFileHelper::SaveStringToFile(TEXT("{}\n{\"type\":\"event\"}\n{}\n"), *(Earlier / TEXT("external/1.envelope")));
		TestEqual(TEXT("Crashes"), SentryLeftReports::Queue(Later, Cleaner()), 0);
		TestEqual(TEXT("Crashes of a later start"), SentryLeftReports::Queue(SentryLeftReports::Claim(Folder, Second), Cleaner()), 0);
		TestFalse(TEXT("They are gone"), IFileManager::Get().DirectoryExists(*Earlier));
	});

	It(TEXT("holds the reports of runs started by hand in one folder, apart from those of a yes"), [this]() {
		const FString ByHand = SentryLeftReports::Claim(Folder, TEXT(""));
		FFileHelper::SaveStringToFile(TEXT("{}"), *(ByHand / TEXT("external/1.envelope")));
		TestEqual(TEXT("The same folder again"), SentryLeftReports::Claim(Folder, TEXT("")), ByHand);
		TestTrue(TEXT("The report is there"), IFileManager::Get().FileExists(*(ByHand / TEXT("external/1.envelope"))));
		TestTrue(TEXT("Not the folder of all reports"), ByHand.StartsWith(Folder / TEXT("")));
		SentryLeftReports::Claim(Folder, First);
		TestFalse(TEXT("A yes throws it away"), IFileManager::Get().DirectoryExists(*ByHand));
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

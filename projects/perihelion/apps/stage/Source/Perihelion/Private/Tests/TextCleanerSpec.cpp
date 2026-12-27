#include "Misc/AutomationTest.h"

#include "HAL/PlatformProcess.h"
#include "Misc/Paths.h"

#include "Reporting/TextCleaner.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a text of a report loses before it leaves the Mac, and what it keeps.
 */
BEGIN_DEFINE_SPEC(FTextCleanerSpec, "Perihelion.TextCleaner", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * Holds a cleaner to what it makes of each text.
 */
void Hold(const Perihelion::FTextCleaner& Cleaner, const TArray<TPair<FString, FString>>& Texts);
END_DEFINE_SPEC(FTextCleanerSpec)

void FTextCleanerSpec::Hold(const Perihelion::FTextCleaner& Cleaner, const TArray<TPair<FString, FString>>& Texts)
{
	for (const auto& [Text, Cleaned] : Texts)
	{
		TestEqual(Text, Cleaner.Clean(Text), Cleaned);
	}
}

void FTextCleanerSpec::Define()
{
	using Perihelion::FTextCleaner;

	/**
	 * A cleaner that knows one person's Mac.
	 */
	const auto Known = []() {
		return FTextCleaner({{TEXT("/Users/ada"), TEXT("~")}, {TEXT("/Users/ada/Stage"), TEXT("<stage>")}}, {TEXT("ada"), TEXT("Lovelace"), TEXT("Adas-Mac"), TEXT("Al")});
	};

	It(TEXT("calls a folder it knows by its own name, the one inside another first"), [this, Known]() {
		Hold(Known(), {
						  {TEXT("Cannot open /Users/ada/Stage/Saved/a.txt"), TEXT("Cannot open <stage>/Saved/a.txt")},
						  {TEXT("/Users/ada/Library/b.txt is gone"), TEXT("~/Library/b.txt is gone")},
						  {TEXT("/users/ADA/Library"), TEXT("~/Library")},
					  });
	});

	It(TEXT("takes the owner out of every other home folder, a temporary folder and a disk"), [this, Known]() {
		Hold(Known(), {
						  {TEXT("file:///Users/grace/c.txt"), TEXT("file://~/c.txt")},
						  {TEXT("/home/grace/c.txt"), TEXT("~/c.txt")},
						  {TEXT("/private/var/folders/x1/abc_def/T/d"), TEXT("<temporary>/T/d")},
						  {TEXT("/Volumes/Graces Disk/e"), TEXT("<volume>/e")},
					  });
	});

	It(TEXT("takes out the names of the person and the machine where they are words, and not within other words"), [this, Known]() {
		Hold(Known(), {
						  {TEXT("Hello Ada, on ADAS-MAC."), TEXT("Hello <name>, on <name>.")},
						  {TEXT("owner=lovelace"), TEXT("owner=<name>")},
						  {TEXT("adapter of the Canada stage"), TEXT("adapter of the Canada stage")},
						  {TEXT("Al dente"), TEXT("Al dente")},
					  });
	});

	It(TEXT("takes out addresses of a network, and leaves the Mac's own, a version, a time and a C++ name"), [this, Known]() {
		Hold(Known(), {
						  {TEXT("client 192.168.1.20:51000 left"), TEXT("client <address>:51000 left")},
						  {TEXT("from fe80::1c2b:3a4d:5e6f:7788"), TEXT("from <address>")},
						  {TEXT("from 2001:db8:85a3:0:0:8a2e:370:7334"), TEXT("from <address>")},
						  {TEXT("listening on 127.0.0.1:30010"), TEXT("listening on 127.0.0.1:30010")},
						  {TEXT("Unreal 5.9.0 at 12:34:56:789"), TEXT("Unreal 5.9.0 at 12:34:56:789")},
						  {TEXT("FDesk::Set failed"), TEXT("FDesk::Set failed")},
					  });
	});

	It(TEXT("knows whose Mac it runs on"), [this]() {
		const FTextCleaner Cleaner = FTextCleaner::OfThisMac();
		const FString Home = FPlatformProcess::UserHomeDir();
		const FString User = FPlatformProcess::UserName(false);

		TestEqual(TEXT("The project's folder"), Cleaner.Clean(FPaths::ConvertRelativePathToFull(FPaths::ProjectDir()) + TEXT("Saved")), TEXT("<stage>/Saved"));
		TestFalse(TEXT("The home folder is out"), Cleaner.Clean(FPaths::Combine(Home, TEXT("a"))).Contains(User));
		TestEqual(TEXT("The machine"), Cleaner.Clean(FString(TEXT("on ")) + FPlatformProcess::ComputerName()), TEXT("on <name>"));
	});
}

#endif

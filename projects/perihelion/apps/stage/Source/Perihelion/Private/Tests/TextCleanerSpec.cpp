#include "Misc/AutomationTest.h"

#include "HAL/PlatformProcess.h"
#include "Misc/Paths.h"

#include "Reporting/TextCleaner.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a text of a report loses before it leaves the machine, and what it keeps.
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
	 * A cleaner that knows one person's machine.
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
						  {TEXT("file:Ada%20Lovelace"), TEXT("file:<name>%20<name>")},
					  });
	});

	It(TEXT("takes out a name with the s of the genitive or a number behind it"), [this, Known]() {
		Hold(Known(), {
						  {TEXT("Adas AirPods, LOVELACES Disk"), TEXT("<name> AirPods, <name> Disk")},
						  {TEXT("Ada's and Ada’s Mac"), TEXT("<name>'s and <name>’s Mac")},
						  {TEXT("ada2 on Adas-Mac-3"), TEXT("<name> on <name>-3")},
						  {TEXT("adastra, Adasse"), TEXT("adastra, Adasse")},
					  });
	});

	It(TEXT("takes out a name of two letters as it is written, and leaves one letter"), [this]() {
		Hold(FTextCleaner({}, {TEXT("Al"), TEXT("E")}), {
															{TEXT("Al, Als Mac"), TEXT("<name>, <name> Mac")},
															{TEXT("al dente, AL, Alto"), TEXT("al dente, AL, Alto")},
															{TEXT("E = 1"), TEXT("E = 1")},
														});
	});

	It(TEXT("takes out a name with a letter outside ASCII at any length and within other letters"), [this]() {
		Hold(FTextCleaner({}, {TEXT("王小明"), TEXT("王"), TEXT("민수"), TEXT("太郎"), TEXT("Иван")}), {
																										   {TEXT("请王小明来"), TEXT("请<name>来")},
																										   {TEXT("老王的Mac"), TEXT("老<name>的Mac")},
																										   {TEXT("민수가"), TEXT("<name>가")},
																										   {TEXT("太郎さん"), TEXT("<name>さん")},
																										   {TEXT("Ивана, ИВАН"), TEXT("<name>а, <name>")},
																									   });
	});

	It(TEXT("takes out a name with accents however a machine writes them"), [this]() {
		Hold(FTextCleaner({}, {TEXT("Jörg"), TEXT("Zoë")}), {
																{TEXT("JÖRG, Jo\u0308rg"), TEXT("<name>, <name>")},
																{TEXT("jorg on Joergs-Mac"), TEXT("<name> on <name>-Mac")},
																{TEXT("Zoës iPhone, zoe"), TEXT("<name>s iPhone, <name>")},
															});
	});

	It(TEXT("finds a name with signs a pattern reads as its own, and nothing without a name"), [this]() {
		Hold(FTextCleaner({}, {TEXT("Ada (Lab.1)")}), {{TEXT("on Ada (Lab.1)"), TEXT("on <name>")}, {TEXT("on Ada (Labs1)"), TEXT("on Ada (Labs1)")}});
		Hold(FTextCleaner({}, {TEXT("")}), {{TEXT("on Ada"), TEXT("on Ada")}});
	});

	It(TEXT("leaves a dash that stands in a name"), [this]() {
		Hold(FTextCleaner({}, {TEXT("–"), TEXT("Büro")}), {{TEXT("lit – or not, Büro"), TEXT("lit – or not, <name>")}});
	});

	It(TEXT("leaves an identifier, whose digits may read as a name"), [this, Known]() {
		Hold(Known(), {{TEXT("2d02e9cd-07d0-3d54-ada1-9350f8ded351"), TEXT("2d02e9cd-07d0-3d54-ada1-9350f8ded351")}});
	});

	It(TEXT("takes out addresses of a network, and leaves the machine's own, a version, a time and a C++ name"), [this, Known]() {
		Hold(Known(), {
						  {TEXT("client 192.168.1.20:51000 left"), TEXT("client <address>:51000 left")},
						  {TEXT("from fe80::1c2b:3a4d:5e6f:7788"), TEXT("from <address>")},
						  {TEXT("from 2001:db8:85a3:0:0:8a2e:370:7334"), TEXT("from <address>")},
						  {TEXT("from 2a02:8071:b783::1c2b:7788"), TEXT("from <address>")},
						  {TEXT("from [2c0f:f248::9]:443"), TEXT("from [<address>]:443")},
						  {TEXT("listening on 127.0.0.1:30010"), TEXT("listening on 127.0.0.1:30010")},
						  {TEXT("Unreal 5.9.0 at 12:34:56:789"), TEXT("Unreal 5.9.0 at 12:34:56:789")},
						  {TEXT("FDesk::Set failed"), TEXT("FDesk::Set failed")},
					  });
	});

	It(TEXT("takes what may be secret out of the address of a page: its query, its fragment, a name and a password"), [this, Known]() {
		Hold(Known(), {
						  {TEXT("GET https://cdn.test/a.tar.gz?token=1&b=2 failed"), TEXT("GET https://cdn.test/a.tar.gz failed")},
						  {TEXT("(https://cdn.test/a#part)"), TEXT("(https://cdn.test/a)")},
						  {TEXT("https://me:secret@cdn.test/a"), TEXT("https://cdn.test/a")},
						  {TEXT("ws://127.0.0.1:30020?key=1"), TEXT("ws://127.0.0.1:30020")},
						  {TEXT("Is it lit? Ask me@desk"), TEXT("Is it lit? Ask me@desk")},
					  });
	});

	It(TEXT("takes out the id of the yes it reports under, in a path and alone"), [this]() {
		const TCHAR* const Consent = TEXT("5f0c3b9e-1d2a-4c6b-8e7f-0123456789ab");
		const FTextCleaner Cleaner = FTextCleaner::OfThisMachine(Consent);
		TestEqual(TEXT("In a path"), Cleaner.Clean(FString::Printf(TEXT("../Saved/Sentry/%s/cache"), Consent)), TEXT("../Saved/Sentry/<consent>/cache"));
		TestEqual(TEXT("Alone"), Cleaner.Clean(Consent), TEXT("<consent>"));
	});

	It(TEXT("knows whose machine it runs on"), [this]() {
		const FTextCleaner Cleaner = FTextCleaner::OfThisMachine(TEXT(""));
		const FString Home = FPlatformProcess::UserHomeDir();
		const FString User = FPlatformProcess::UserName(false);

		TestEqual(TEXT("The project's folder"), Cleaner.Clean(FPaths::ConvertRelativePathToFull(FPaths::ProjectDir()) + TEXT("Saved")), TEXT("<stage>/Saved"));
		TestFalse(TEXT("The home folder is out"), Cleaner.Clean(FPaths::Combine(Home, TEXT("a"))).Contains(User));
		TestEqual(TEXT("The machine"), Cleaner.Clean(FString(TEXT("on ")) + FPlatformProcess::ComputerName()), TEXT("on <name>"));
	});
}

#endif

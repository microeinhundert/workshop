#include "Misc/AutomationTest.h"

#include "Containers/StringConv.h"

#include "Reporting/SentryReportCleaner.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a report loses before it leaves the machine, and what of it stays as it was.
 */
BEGIN_DEFINE_SPEC(FSentryReportCleanerSpec, "Perihelion.SentryReportCleaner", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A cleaner of the reports of one person's Mac.
 */
static Perihelion::FSentryReportCleaner Cleaner();

/**
 * Some text as the bytes of a file.
 */
static TArray<uint8> Bytes(const FString& Text);

/**
 * The bytes of a file as text.
 */
static FString Text(const TArray<uint8>& Bytes);
END_DEFINE_SPEC(FSentryReportCleanerSpec)

Perihelion::FSentryReportCleaner FSentryReportCleanerSpec::Cleaner()
{
	return Perihelion::FSentryReportCleaner(Perihelion::FTextCleaner({{TEXT("/Users/ada"), TEXT("~")}}, {TEXT("ada")}));
}

TArray<uint8> FSentryReportCleanerSpec::Bytes(const FString& Text)
{
	const FTCHARToUTF8 Converted(*Text);

	return TArray<uint8>(reinterpret_cast<const uint8*>(Converted.Get()), Converted.Length());
}

FString FSentryReportCleanerSpec::Text(const TArray<uint8>& Bytes)
{
	const FUTF8ToTCHAR Converted(reinterpret_cast<const ANSICHAR*>(Bytes.GetData()), Bytes.Num());

	return FString::ConstructFromPtrSize(Converted.Get(), Converted.Length());
}

void FSentryReportCleanerSpec::Define()
{
	It(TEXT("cleans every text, however deep it lies"), [this]() {
		const TOptional<FString> Report = Cleaner().Clean(TEXT(R"({"message":"at /Users/ada/a","exception":{"values":[{"value":"for ada","notes":["/Users/grace/b"]}]}})"));
		TestEqual(TEXT("The report"), Report.Get(TEXT("")), TEXT(R"({"message":"at ~/a","exception":{"values":[{"value":"for <name>","notes":["~/b"]}]}})"));
	});

	It(TEXT("drops the fields that describe the person or the machine, wherever they are"), [this]() {
		const TOptional<FString> Report = Cleaner().Clean(TEXT(R"({"user":{"id":"7"},"server_name":"x","extra":{"command_line":"-a"},"attributes":{"server.address":{"value":"x"}},"request":{},"level":"error"})"));
		TestEqual(TEXT("The report"), Report.Get(TEXT("")), TEXT(R"({"extra":{},"attributes":{},"level":"error"})"));
	});

	It(TEXT("keeps the name of a file or a module, and not its folder"), [this]() {
		const TOptional<FString> Report = Cleaner().Clean(TEXT(R"({"frames":[{"package":"/Applications/Stage.app/Contents/MacOS/Stage","abs_path":"/opt/work/Desk.cpp"}],"images":[{"code_file":"/usr/lib/libobjc.dylib"}]})"));
		TestEqual(TEXT("The report"), Report.Get(TEXT("")), TEXT(R"({"frames":[{"package":"Stage","abs_path":"Desk.cpp"}],"images":[{"code_file":"libobjc.dylib"}]})"));
	});

	It(TEXT("leaves numbers, truths and nothings as they were, digit by digit"), [this]() {
		const FString Json = TEXT(R"({"address":18446744073709551615,"at":1766830000.123456,"handled":false,"release":null})");
		TestEqual(TEXT("The report"), Cleaner().Clean(Json).Get(TEXT("")), Json);
	});

	It(TEXT("refuses what it cannot read"), [this]() {
		TestFalse(TEXT("No JSON"), Cleaner().Clean(TEXT("at /Users/ada/a")).IsSet());
		TestFalse(TEXT("Half an object"), Cleaner().Clean(TEXT(R"({"message":"at /Users)")).IsSet());
	});

	It(TEXT("says of an error that it is the stage's, beside the tags and the fingerprint it has"), [this]() {
		TestEqual(TEXT("One without either"), Cleaner().CleanEvent(TEXT(R"({"message":"for ada"})")).Get(TEXT("")), TEXT(R"({"message":"for <name>","tags":{"app":"stage"},"fingerprint":["{{ default }}","stage"]})"));
		TestEqual(TEXT("One with both"), Cleaner().CleanEvent(TEXT(R"({"tags":{"CrashType":"Assert","app":"x"},"fingerprint":["ensure"]})")).Get(TEXT("")), TEXT(R"({"tags":{"CrashType":"Assert","app":"stage"},"fingerprint":["ensure","stage"]})"));
	});

	It(TEXT("says of a trace that it is the stage's, with no fingerprint, since nothing groups traces"), [this]() {
		TestEqual(TEXT("The trace"), Cleaner().CleanEvent(TEXT(R"({"type":"transaction"})")).Get(TEXT("")), TEXT(R"({"type":"transaction","tags":{"app":"stage"}})"));
	});

	It(TEXT("says of a line of the log that it is the stage's in an attribute, since a line has no tags"), [this]() {
		TestEqual(TEXT("A line with attributes"), Cleaner().CleanLogLine(TEXT(R"({"body":"for ada","attributes":{"category":{"value":"LogInit"}}})")).Get(TEXT("")),
			TEXT(R"({"body":"for <name>","attributes":{"category":{"value":"LogInit"},"app":{"type":"string","value":"stage"}}})"));
		TestEqual(TEXT("A line without"), Cleaner().CleanLogLine(TEXT(R"({"body":""})")).Get(TEXT("")), TEXT(R"({"body":"","attributes":{"app":{"type":"string","value":"stage"}}})"));
	});

	It(TEXT("keeps the version and the environment a report is filed under, whatever the person is called"), [this]() {
		const Perihelion::FSentryReportCleaner Namesake(Perihelion::FTextCleaner({}, {TEXT("stage"), TEXT("production")}));
		const FString Event = Namesake.CleanEvent(TEXT(R"({"release":"perihelion-stage@1.0.0","environment":"production","extra":{"release":"of stage"}})")).Get(TEXT(""));
		const FString Line = Namesake.CleanLogLine(TEXT(R"({"attributes":{"sentry.release":{"value":"perihelion-stage@1.0.0"},"sentry.environment":{"value":"production"},"owner":{"value":"stage"}}})")).Get(TEXT(""));

		// Every field, in whatever order: JSON knows none.
		for (const TCHAR* const Part : {TEXT(R"("release":"perihelion-stage@1.0.0")"), TEXT(R"("environment":"production")"), TEXT(R"("extra":{"release":"of <name>"})")})
		{
			TestTrue(FString::Printf(TEXT("An error has %s"), Part), Event.Contains(Part));
		}

		for (const TCHAR* const Part : {TEXT(R"("sentry.release":{"value":"perihelion-stage@1.0.0"})"), TEXT(R"("sentry.environment":{"value":"production"})"), TEXT(R"("owner":{"value":"<name>"})")})
		{
			TestTrue(FString::Printf(TEXT("A line of the log has %s"), Part), Line.Contains(Part));
		}
	});

	It(TEXT("keeps in a crash the address it goes to and the version it is filed under, without which Sentry refuses it"), [this]() {
		const Perihelion::FSentryReportCleaner Namesake(Perihelion::FTextCleaner({}, {TEXT("stage"), TEXT("production")}));
		const TOptional<TArray<uint8>> Cleaned =
			Namesake.CleanEnvelope(Bytes(TEXT("{\"dsn\":\"http://public@127.0.0.1:9000/1\",\"trace\":{\"public_key\":\"public\",\"release\":\"perihelion-stage@1.0.0\",\"environment\":\"production\",\"user\":\"7\"}}\n{\"type\":\"event\"}\n{}\n")));

		if (TestTrue(TEXT("It is cleaned"), Cleaned.IsSet()))
		{
			FString Header;
			Text(Cleaned.GetValue()).Split(TEXT("\n"), &Header, nullptr);
			TestTrue(TEXT("The address"), Header.Contains(TEXT("\"dsn\":\"http://public@127.0.0.1:9000/1\"")));
			TestTrue(TEXT("The version"), Header.Contains(TEXT("\"release\":\"perihelion-stage@1.0.0\"")));
			TestTrue(TEXT("The environment"), Header.Contains(TEXT("\"environment\":\"production\"")));
			TestFalse(TEXT("The person"), Header.Contains(TEXT("user")));
		}
	});

	It(TEXT("refuses an error and a line it cannot read"), [this]() {
		TestFalse(TEXT("An error"), Cleaner().CleanEvent(TEXT("ada")).IsSet());
		TestFalse(TEXT("A line"), Cleaner().CleanLogLine(TEXT("ada")).IsSet());
	});

	It(TEXT("keeps the event of a crash, cleaned and with whose it is, and nothing that is attached to it"), [this]() {
		// The length of an item counts bytes, and the umlaut has two.
		const FString Event = TEXT(R"({"message":"für ada"})");
		const FString Envelope =
			FString::Printf(TEXT("{\"event_id\":\"1\"}\n{\"type\":\"attachment\",\"length\":13,\"filename\":\"x.dmp\"}\n/Users/ada/a\n\n{\"type\":\"event\",\"length\":%d}\n%s\n{\"type\":\"session\"}\n{\"did\":\"ada\"}\n"), Bytes(Event).Num(), *Event);
		const TOptional<TArray<uint8>> Cleaned = Cleaner().CleanEnvelope(Bytes(Envelope));

		if (TestTrue(TEXT("It is cleaned"), Cleaned.IsSet()))
		{
			TestEqual(TEXT("The envelope"), Text(Cleaned.GetValue()), TEXT("{\"event_id\":\"1\"}\n{\"type\":\"event\",\"length\":88}\n{\"message\":\"für <name>\",\"tags\":{\"app\":\"stage\"},\"fingerprint\":[\"{{ default }}\",\"stage\"]}\n"));
		}
	});

	It(TEXT("refuses the file of a crash that holds no event it can read"), [this]() {
		TestFalse(TEXT("An empty file"), Cleaner().CleanEnvelope({}).IsSet());
		TestFalse(TEXT("No event"), Cleaner().CleanEnvelope(Bytes(TEXT("{}\n{\"type\":\"session\"}\n{}\n"))).IsSet());
		TestFalse(TEXT("A cut event"), Cleaner().CleanEnvelope(Bytes(TEXT("{}\n{\"type\":\"event\",\"length\":900}\n{\"message\":\"at /Users"))).IsSet());
	});

	It(TEXT("refuses the file of a crash that ends behind a header, with no end of the line"), [this]() {
		TestFalse(TEXT("The report's header"), Cleaner().CleanEnvelope(Bytes(TEXT("{}"))).IsSet());
		TestFalse(TEXT("An event's with a length"), Cleaner().CleanEnvelope(Bytes(TEXT("{}\n{\"type\":\"event\",\"length\":900}"))).IsSet());
		TestFalse(TEXT("An event's without one"), Cleaner().CleanEnvelope(Bytes(TEXT("{}\n{\"type\":\"event\"}"))).IsSet());
		TestFalse(TEXT("An attachment's"), Cleaner().CleanEnvelope(Bytes(TEXT("{}\n{\"type\":\"attachment\",\"length\":0}"))).IsSet());
	});
}

#endif

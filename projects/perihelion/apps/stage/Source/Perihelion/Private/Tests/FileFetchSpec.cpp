#include "Misc/AutomationTest.h"

#include "HttpManager.h"
#include "HttpModule.h"

#include "HallSound/FileFetch.h"
#include "StandInLauncher.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The way of a file to the stage: by an ID alone, over the loopback address, whole or not at all.
 */
BEGIN_DEFINE_SPEC(FFileFetchSpec, "Perihelion.FileFetch", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The port a test serves files on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47900;

/**
 * An ID as those who serve files make them.
 */
const FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");

/**
 * The path a test asks for a file at.
 */
const FString Path = FString::Printf(TEXT("/files/%s.bin"), *Id);

/**
 * What answers in the Launcher's place, while a test runs.
 */
TUniquePtr<Perihelion::FStandInLauncher> Launcher;

/**
 * A file of some length, bytes, that tells its places apart.
 */
static TArray<uint8> File(const int32 Length)
{
	TArray<uint8> Bytes;
	Bytes.SetNumUninitialized(Length);

	for (int32 Index = 0; Index < Length; ++Index)
	{
		Bytes[Index] = static_cast<uint8>(Index * 31 + Index / 256);
	}

	return Bytes;
}

/**
 * Asks for the file, of a megabyte at most.
 */
[[nodiscard]] Perihelion::FileFetch::FFetch Ask(TFunction<void(Perihelion::FileFetch::FOutcome&&)> OnDone) const
{
	using namespace Perihelion;

	return FileFetch::Fetch(FileFetch::AddressOf(Port, TEXTVIEW("/files/"), Id, TEXTVIEW(".bin")), {.MostBytes = 1024 * 1024, .TimeoutSeconds = 20.0f}, MoveTemp(OnDone));
}

/**
 * Asks for the file and waits for what that ends in.
 */
TOptional<Perihelion::FileFetch::FOutcome> Fetched() const
{
	TOptional<Perihelion::FileFetch::FOutcome> Outcome;
	const Perihelion::FileFetch::FFetch Held = Ask([&Outcome](Perihelion::FileFetch::FOutcome&& Got) {
		Outcome.Emplace(MoveTemp(Got));
	});
	Perihelion::FStandInLauncher::Work([&Outcome]() {
		return Outcome.IsSet();
	});

	return Outcome;
}

/**
 * Checks that asking for the file ends in an error that says something.
 */
void TestFails(const TCHAR* const Saying)
{
	const TOptional<Perihelion::FileFetch::FOutcome> Outcome = Fetched();

	if (TestTrue(TEXT("It ends in an error"), Outcome && Outcome->HasError()))
	{
		TestTrue(FString::Printf(TEXT("\"%s\" says \"%s\""), *Outcome->GetError(), Saying), Outcome->GetError().Contains(Saying));
	}
}

END_DEFINE_SPEC(FFileFetchSpec)

void FFileFetchSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("asks the loopback address alone, for what an ID names"), [this]() {
		TestEqual(TEXT("A file"), FileFetch::AddressOf(49152, TEXTVIEW("/files/"), Id, TEXTVIEW(".bin")).Get(FString()), FString::Printf(TEXT("http://127.0.0.1:49152/files/%s.bin"), *Id));

		for (const FString& Other :
			{FString(), FString(TEXT("/etc/passwd")), FString(TEXT("../../reports.json")), FString(TEXT("http://example.com/a.wav")), Id.ToUpper(), Id.LeftChop(1), Id + TEXT("0"), Id.LeftChop(3) + TEXT("/.."), Id.LeftChop(1) + TEXT("?")})
		{
			TestFalse(FString::Printf(TEXT("\"%s\" has no address"), *Other), FileFetch::AddressOf(49152, TEXTVIEW("/files/"), Other, TEXTVIEW(".bin")).IsSet());
		}
	});

	It(TEXT("takes a port as who serves the files writes it, and no other text"), [this]() {
		TestEqual(TEXT("A port"), FileFetch::PortOf(TEXT("49152")).Get(0), 49152);

		for (const TCHAR* const Text : {TEXT(""), TEXT("80"), TEXT("70000"), TEXT("1024@"), TEXT("49152@example.com"), TEXT("port")})
		{
			TestFalse(FString::Printf(TEXT("\"%s\" is none"), Text), FileFetch::PortOf(Text).IsSet());
		}
	});

	Describe(TEXT("from a server on the loopback address"), [this]() {
		BeforeEach([this]() {
			Launcher = MakeUnique<FStandInLauncher>(++Port);
			TestTrue(TEXT("It listens"), Launcher->Listens());
			// The stand-in may still be sending as the stage ends a request, and
			// the engine's server then says that its send failed.
			AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
		});

		AfterEach([this]() {
			Launcher.Reset();
		});

		It(TEXT("hands over every byte"), [this]() {
			const TArray<uint8> Whole = File(700000);
			Launcher->Serve(Path, Whole);
			const TOptional<FileFetch::FOutcome> Outcome = Fetched();

			TestTrue(TEXT("The file is as it was"), Outcome && Outcome->HasValue() && Outcome->GetValue() == Whole);
		});

		It(TEXT("takes a file whose connection is cut in the middle for one that did not come"), [this]() {
			AddExpectedMessagePlain(TEXT("Body stream read failed"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, -1);
			AddExpectedMessagePlain(TEXT("body_stream_read_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
			Launcher->ServeCut(Path, File(300000), 700000);
			const TOptional<FileFetch::FOutcome> Outcome = Fetched();

			TestTrue(TEXT("It ends in an error"), Outcome && Outcome->HasError());
			AddInfo(Outcome && Outcome->HasError() ? Outcome->GetError() : TEXT("There is no error"));
		});

		It(TEXT("stops a file that is longer than it may be where it passes that"), [this]() {
			Launcher->Serve(Path, File(6 * 1024 * 1024));
			TestFails(TEXT("was stopped there"));
		});

		It(TEXT("refuses a file it is sent on to"), [this]() {
			Launcher->Serve(TEXT("/elsewhere.bin"), File(1000));
			Launcher->Serve(Path, {}, EHttpServerResponseCodes::Redirect, FString::Printf(TEXT("http://127.0.0.1:%d/elsewhere.bin"), Port));
			TestFails(TEXT("answers with"));
		});

		It(TEXT("refuses a file that comes with an error"), [this]() {
			Launcher->Serve(Path, File(1000), EHttpServerResponseCodes::NotFound);
			TestFails(TEXT("answers with 404"));
		});

		It(TEXT("hands nothing over of a fetch that was let go, or that another took the place of"), [this]() {
			Launcher->Serve(Path, File(1000));
			TArray<FString> Came;

			/**
			 * Notes that a file came.
			 */
			const auto Noting = [&Came](const TCHAR* const Name) {
				return [&Came, Name](FileFetch::FOutcome&&) {
					Came.Add(Name);
				};
			};

			{
				const FileFetch::FFetch LetGo = Ask(Noting(TEXT("let go")));
			}

			FileFetch::FFetch Held = Ask(Noting(TEXT("first")));
			Held = Ask(Noting(TEXT("second")));
			FStandInLauncher::Work([&Came]() {
				return Came.Contains(TEXT("second"));
			});
			// Long enough for an answer to the others to have come too.
			int32 Ticks = 0;
			FStandInLauncher::Work([&Ticks]() {
				return ++Ticks > 60;
			});

			TestEqual(TEXT("What came"), FString::Join(Came, TEXT(", ")), FString(TEXT("second")));
		});

		It(TEXT("ends the request of a fetch that was let go, though nothing has answered it"), [this]() {
			Launcher->Hold(Path);
			TArray<FHttpRequestRef> Asked;
			FHttpManager& Manager = FHttpModule::Get().GetHttpManager();
			const FDelegateHandle Noting = Manager.OnRequestAdded().AddLambda([&Asked](const FHttpRequestRef& Request) {
				Asked.Add(Request);
			});

			{
				const FileFetch::FFetch LetGo = Ask([](FileFetch::FOutcome&&) {});
			}

			Manager.OnRequestAdded().Remove(Noting);

			if (!TestEqual(TEXT("The requests it made"), Asked.Num(), 1))
			{
				return;
			}

			// Without an answer a request that nobody ended is under way until its time is up, 20 seconds on.
			FStandInLauncher::Work([&Asked]() {
				return Asked[0]->GetStatus() != EHttpRequestStatus::Processing;
			});

			TestTrue(TEXT("It is no longer under way"), Asked[0]->GetStatus() == EHttpRequestStatus::Failed);
			TestTrue(TEXT("It was ended, not answered"), Asked[0]->GetFailureReason() == EHttpFailureReason::Cancelled);
		});
	});
}

#endif

#include "Misc/AutomationTest.h"

#include "Engine/World.h"
#include "GameFramework/Actor.h"

#include "HallSound/AnnouncementFetch.h"
#include "HallSound/HallSoundComponent.h"
#include "RenderedSound.h"
#include "StandInLauncher.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * The voice's way to the stage: by an ID alone, over the loopback address, from memory into the hall.
 */
BEGIN_DEFINE_SPEC(FAnnouncementFetchSpec, "Perihelion.AnnouncementFetch", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The port a test serves a sound on: each its own, since the system holds one back for a while after its use.
 */
int32 Port = 47931;

/**
 * An ID as the Launcher makes them.
 */
FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");

/**
 * What answers in the Launcher's place, while a test runs.
 */
TUniquePtr<Perihelion::FStandInLauncher> Launcher;

/**
 * The path the ID's greeting is asked for at.
 */
FString GreetingPath() const
{
	return FString::Printf(TEXT("/%s/greeting.wav"), *Id);
}

/**
 * Half a second of a deep tone, in the kind of file the Launcher's voice comes in.
 */
static TArray<uint8> VoiceFile()
{
	return Perihelion::FStandInLauncher::Tone(300.0, 0.5);
}

/**
 * Fetches a part of an announcement and waits for what it ends in.
 */
TOptional<Perihelion::AnnouncementFetch::FOutcome> Fetched(const FString& Asked, const Perihelion::AnnouncementFetch::EPart Part) const
{
	using namespace Perihelion;

	TOptional<AnnouncementFetch::FOutcome> Outcome;
	const FileFetch::FFetch Held = AnnouncementFetch::Fetch(Port, Asked, Part, [&Outcome](AnnouncementFetch::FOutcome&& Got) {
		Outcome.Emplace(MoveTemp(Got));
	});
	Perihelion::FStandInLauncher::Work([&Outcome]() {
		return Outcome.IsSet();
	});

	return Outcome;
}

END_DEFINE_SPEC(FAnnouncementFetchSpec)

void FAnnouncementFetchSpec::Define()
{
	using namespace Perihelion;
	using AnnouncementFetch::EPart;

	It(TEXT("asks the loopback address for a sound of an ID"), [this]() {
		TestEqual(TEXT("The greeting"), AnnouncementFetch::AddressOf(49152, Id, EPart::Greeting).Get(FString()), FString::Printf(TEXT("http://127.0.0.1:49152/%s/greeting.wav"), *Id));
		TestEqual(TEXT("The welcome"), AnnouncementFetch::AddressOf(49152, Id, EPart::Welcome).Get(FString()), FString::Printf(TEXT("http://127.0.0.1:49152/%s/welcome.wav"), *Id));
	});

	It(TEXT("refuses a path, an address and anything else that is no ID"), [this]() {
		for (const FString& Asked :
			{FString(), FString(TEXT("/etc/passwd")), FString(TEXT("../../reports.json")), FString(TEXT("http://example.com/a.wav")), Id.ToUpper(), Id.LeftChop(1), Id + TEXT("0"), Id.LeftChop(3) + TEXT("/.."), Id.LeftChop(1) + TEXT("?")})
		{
			TestFalse(FString::Printf(TEXT("\"%s\" has no address"), *Asked), AnnouncementFetch::AddressOf(Port, Asked, EPart::Greeting).IsSet());
		}
	});

	Describe(TEXT("from a server on the loopback address"), [this]() {
		BeforeEach([this]() {
			Launcher = MakeUnique<FStandInLauncher>(++Port);
			TestTrue(TEXT("It listens"), Launcher->Listens());
		});

		AfterEach([this]() {
			Launcher.Reset();
		});

		It(TEXT("plays what it fetched, which is no asset"), [this]() {
			Launcher->Serve(GreetingPath(), VoiceFile());
			TOptional<AnnouncementFetch::FOutcome> Outcome = Fetched(Id, EPart::Greeting);

			if (!TestTrue(TEXT("It came"), Outcome && Outcome->HasValue()))
			{
				return;
			}

			const TSharedRef<const FSoundClip> Voice = MakeShared<const FSoundClip>(Outcome->StealValue());
			FRenderedSound Rendered;
			UPerihelionHallSoundComponent* const Pa = NewObject<UPerihelionHallSoundComponent>(Rendered.World().SpawnActor<AActor>());
			Pa->RegisterComponent();
			Pa->Open();
			Rendered.Listen(FVector(0.0, 1.7, 20.0));
			Pa->Lay({{{.Clip = Voice}}});
			Pa->Play(0.0);
			Rendered.Run(0.4, [](double) {});
			Pa->Close();

			// The voice swings 300 times a second, so its loudest samples come in every tenth of one.
			TestTrue(TEXT("It is heard in the hall"), Rendered.Peak(4800, 9600) > 0.05f && Rendered.Peak(14400, 19200) > 0.05f);
		});

		It(TEXT("says why there is none where the server has none, or serves something else"), [this]() {
			Launcher->Serve(GreetingPath(), {'<', 'h', 't', 'm', 'l', '>'});
			const TOptional<AnnouncementFetch::FOutcome> Page = Fetched(Id, EPart::Greeting);
			const TOptional<AnnouncementFetch::FOutcome> Missing = Fetched(Id, EPart::Welcome);
			const TOptional<AnnouncementFetch::FOutcome> Refused = Fetched(TEXT("../greeting"), EPart::Greeting);

			TestTrue(TEXT("A page"), Page && Page->HasError());
			TestTrue(TEXT("Nothing there"), Missing && Missing->HasError());
			TestTrue(TEXT("No ID"), Refused && Refused->HasError());
		});

		It(TEXT("stops a body that is longer than the longest sound's file where it passes that"), [this]() {
			TArray<uint8> Long = VoiceFile();
			Long.AddZeroed(SoundClips::MostWavBytes(AnnouncementFetch::LongestSeconds) + 4 * 1024 * 1024 - Long.Num());
			Launcher->Serve(GreetingPath(), Long);
			// The stand-in may still be sending as the stage ends the request, and the
			// engine's server then says that its send failed: in one run of some hundred.
			AddExpectedMessagePlain(TEXT("socket_send_failure"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, -1);
			const TOptional<AnnouncementFetch::FOutcome> Outcome = Fetched(Id, EPart::Greeting);

			if (TestTrue(TEXT("It ends in an error"), Outcome && Outcome->HasError()))
			{
				TestTrue(FString::Printf(TEXT("It was stopped as it came: %s"), *Outcome->GetError()), Outcome->GetError().Contains(TEXT("was stopped there")));
			}
		});
	});
}

#endif

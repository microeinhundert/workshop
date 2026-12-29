#include "Misc/AutomationTest.h"

#include "Audio.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "HAL/PlatformProcess.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "HttpPath.h"
#include "HttpServerModule.h"
#include "HttpServerRequest.h"
#include "HttpServerResponse.h"
#include "IHttpRouter.h"

#include "HallSound/AnnouncementFetch.h"
#include "HallSound/HallSoundComponent.h"
#include "RenderedSound.h"

#if WITH_DEV_AUTOMATION_TESTS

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
TSharedPtr<IHttpRouter> Router;

/**
 * What a request asks it, by its handle.
 */
TArray<FHttpRouteHandle> Routes;

/**
 * Serves bytes at a path, with a code of its own and, where it sends the client on, the address to go to.
 */
void Serve(const FString& Path, const TArray<uint8>& Bytes, const EHttpServerResponseCodes Code = EHttpServerResponseCodes::Ok, const FString& Location = FString())
{
	Routes.Add(Router->BindRoute(FHttpPath(Path), EHttpServerRequestVerbs::VERB_GET, FHttpRequestHandler::CreateLambda([Bytes, Code, Location](const FHttpServerRequest&, const FHttpResultCallback& OnComplete) {
		TUniquePtr<FHttpServerResponse> Response = FHttpServerResponse::Create(TArray<uint8>(Bytes), TEXT("audio/wav"));
		Response->Code = Code;

		if (!Location.IsEmpty())
		{
			Response->Headers.Add(TEXT("Location"), {Location});
		}

		OnComplete(MoveTemp(Response));

		return true;
	})));
}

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
	TArray<int16> Voice;

	for (int32 Frame = 0; Frame < 12000; ++Frame)
	{
		Voice.Add(static_cast<int16>(12000.0 * FMath::Sin(UE_DOUBLE_TWO_PI * 300.0 * Frame / 24000.0)));
	}

	TArray<uint8> File;
	SerializeWaveFile(File, reinterpret_cast<const uint8*>(Voice.GetData()), static_cast<int32>(Voice.NumBytes()), 1, 24000);

	return File;
}

/**
 * Fetches a part of an announcement and waits for what it ends in.
 */
TOptional<Perihelion::AnnouncementFetch::FOutcome> Fetched(const FString& Asked, const Perihelion::AnnouncementFetch::EPart Part) const
{
	using namespace Perihelion;

	TOptional<AnnouncementFetch::FOutcome> Outcome;
	AnnouncementFetch::Fetch(Port, Asked, Part, [&Outcome](AnnouncementFetch::FOutcome&& Got) {
		Outcome.Emplace(MoveTemp(Got));
	});

	for (int32 Wait = 0; Wait < 1000 && !Outcome; ++Wait)
	{
		FHttpServerModule::Get().Tick(0.01f);
		FHttpModule::Get().GetHttpManager().Tick(0.01f);
		FPlatformProcess::Sleep(0.005f);
	}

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

	It(TEXT("takes a port as the Launcher writes it, and no other text"), [this]() {
		TestEqual(TEXT("A port"), AnnouncementFetch::PortOf(TEXT("49152")).Get(0), 49152);

		for (const TCHAR* const Text : {TEXT(""), TEXT("80"), TEXT("70000"), TEXT("49152@example.com"), TEXT("port")})
		{
			TestFalse(FString::Printf(TEXT("\"%s\" is none"), Text), AnnouncementFetch::PortOf(Text).IsSet());
		}
	});

	Describe(TEXT("from a server on the loopback address"), [this]() {
		BeforeEach([this]() {
			Router = FHttpServerModule::Get().StartListener(++Port);
			TestTrue(TEXT("It listens"), Router.IsValid());
		});

		AfterEach([this]() {
			for (const FHttpRouteHandle& Route : Routes)
			{
				Router->UnbindRoute(Route);
			}

			Routes.Reset();
			Router.Reset();
			FHttpServerModule::Get().StopListener(Port);
		});

		It(TEXT("plays what it fetched, which is no asset"), [this]() {
			Serve(GreetingPath(), VoiceFile());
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
			Pa->Play({{{.Clip = Voice}}}, 0.0);
			Rendered.Run(0.4, [](double) {});
			Pa->Close();

			// The voice swings 300 times a second, so its loudest samples come in every tenth of one.
			TestTrue(TEXT("It is heard in the hall"), Rendered.Peak(4800, 9600) > 0.05f && Rendered.Peak(14400, 19200) > 0.05f);
		});

		It(TEXT("says why there is none where the server has none, or serves something else"), [this]() {
			Serve(GreetingPath(), {'<', 'h', 't', 'm', 'l', '>'});
			const TOptional<AnnouncementFetch::FOutcome> Page = Fetched(Id, EPart::Greeting);
			const TOptional<AnnouncementFetch::FOutcome> Missing = Fetched(Id, EPart::Welcome);
			const TOptional<AnnouncementFetch::FOutcome> Refused = Fetched(TEXT("../greeting"), EPart::Greeting);

			TestTrue(TEXT("A page"), Page && Page->HasError());
			TestTrue(TEXT("Nothing there"), Missing && Missing->HasError());
			TestTrue(TEXT("No ID"), Refused && Refused->HasError());
		});

		It(TEXT("refuses a sound it is sent on to, and one that comes with an error"), [this]() {
			Serve(TEXT("/elsewhere.wav"), VoiceFile());
			Serve(GreetingPath(), {}, EHttpServerResponseCodes::Redirect, FString::Printf(TEXT("http://127.0.0.1:%d/elsewhere.wav"), Port));
			Serve(FString::Printf(TEXT("/%s/welcome.wav"), *Id), VoiceFile(), EHttpServerResponseCodes::NotFound);
			const TOptional<AnnouncementFetch::FOutcome> SentOn = Fetched(Id, EPart::Greeting);
			const TOptional<AnnouncementFetch::FOutcome> Missing = Fetched(Id, EPart::Welcome);

			TestTrue(TEXT("Sent on"), SentOn && SentOn->HasError());
			TestTrue(TEXT("With an error"), Missing && Missing->HasError());
		});
	});
}

#endif

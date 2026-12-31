#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Score/OpeningSource.h"
#include "Stage/Desk.h"
#include "Venue/ScreenPicture.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the screens' picture follows from, which says when the hall's bounce is captured again.
 */
BEGIN_DEFINE_SPEC(FScreenPictureSpec, "Perihelion.ScreenPicture", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The command that shows one plain layer at a level on every LED panel.
 */
static FPerihelionScreens PlainAt(const double Level)
{
	FPerihelionScreenUse Use;
	FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("Plain");
	Layer.Generator = EPerihelionScreenGenerator::Gradient;
	Layer.Level = FPerihelionNumbers::Hard(Level);

	return {{Use}};
}

END_DEFINE_SPEC(FScreenPictureSpec)

void FScreenPictureSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("is another on a frozen stage once a use of the screens comes, changes or goes, and the same while none does"), [this]() {
		FDesk Desk;
		FPerihelionTransport Transport;
		Transport.Seconds = 16.25;
		Transport.bIsPlaying = false;
		Desk.SetTransport(Transport);
		Desk.Freeze();
		const FScreenPicture Bare = FScreenPicture::Of(Desk.Frame());

		Desk.SetScreens(PlainAt(0.5));
		const FScreenPicture Dim = FScreenPicture::Of(Desk.Frame());
		TestTrue(TEXT("Come"), Dim != Bare);
		TestTrue(TEXT("Asked again"), FScreenPicture::Of(Desk.Frame()) == Dim);

		Desk.SetScreens(PlainAt(1.0));
		TestTrue(TEXT("Changed"), FScreenPicture::Of(Desk.Frame()) != Dim);

		Desk.Release({{EPerihelionChannel::Screens}});
		TestTrue(TEXT("Gone"), FScreenPicture::Of(Desk.Frame()) == Bare);
	});

	It(TEXT("is another once a rail or a flown batten hangs elsewhere"), [this]() {
		const FShowFrame Frame = Score::FrameAt(16.25);
		FShowFrame Risen = Frame;
		Risen.Rails[2].Height += 0.5;
		FShowFrame Leant = Frame;
		Leant.Flown[7].Tilt += 1.0;

		TestTrue(TEXT("The rail"), FScreenPicture::Of(Risen) != FScreenPicture::Of(Frame));
		TestTrue(TEXT("The batten"), FScreenPicture::Of(Leant) != FScreenPicture::Of(Frame));
	});

	It(TEXT("is another once something else plays in the same state"), [this]() {
		const FShowFrame Frame = Score::FrameAt(16.25);
		FShowFrame Other = Frame;
		Other.Show.Source = MakeShared<FOpeningSource>(Score::BuiltIn());

		TestTrue(TEXT("Another source's"), FScreenPicture::Of(Other) != FScreenPicture::Of(Frame));
	});
}

#endif

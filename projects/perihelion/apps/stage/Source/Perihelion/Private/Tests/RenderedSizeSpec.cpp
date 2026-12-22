#include "Misc/AutomationTest.h"

#include "Capture/RenderedSize.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The log line that says what size the view renders at, which `npm run unreal:capture` reads, and when a run writes it.
 */
BEGIN_DEFINE_SPEC(FRenderedSizeSpec, "Perihelion.RenderedSize", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FRenderedSizeSpec)

void FRenderedSizeSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The line"), [this]() {
		It(TEXT("names the size the view renders at before upscaling and the size it is upscaled to, as the capture command reads it (#2487)"), [this]() {
			TestEqual(TEXT("Line"), FRenderedSize::LineOf(FIntPoint(1172, 660), FIntPoint(1920, 1080)), FString(TEXT("The view renders at 1172x660 and is upscaled to 1920x1080.")));
		});
	});

	Describe(TEXT("Observe"), [this]() {
		It(TEXT("gives the line for the first frame and again only where a size changed, so a run's log holds one line per size (#2487)"), [this]() {
			FRenderedSize Sizes;

			const TOptional<FString> First = Sizes.Observe(FIntPoint(960, 540), FIntPoint(1920, 1080));
			const TOptional<FString> Same = Sizes.Observe(FIntPoint(960, 540), FIntPoint(1920, 1080));
			const TOptional<FString> Rendered = Sizes.Observe(FIntPoint(1172, 660), FIntPoint(1920, 1080));
			const TOptional<FString> Output = Sizes.Observe(FIntPoint(1172, 660), FIntPoint(2560, 1440));
			const TOptional<FString> Held = Sizes.Observe(FIntPoint(1172, 660), FIntPoint(2560, 1440));

			TestEqual(TEXT("The first frame"), First.Get(TEXT("none")), FString(TEXT("The view renders at 960x540 and is upscaled to 1920x1080.")));
			TestFalse(TEXT("The same sizes again"), Same.IsSet());
			TestEqual(TEXT("A new rendered size"), Rendered.Get(TEXT("none")), FString(TEXT("The view renders at 1172x660 and is upscaled to 1920x1080.")));
			TestEqual(TEXT("A new output size"), Output.Get(TEXT("none")), FString(TEXT("The view renders at 1172x660 and is upscaled to 2560x1440.")));
			TestFalse(TEXT("The new sizes held"), Held.IsSet());
		});
	});
}

#endif

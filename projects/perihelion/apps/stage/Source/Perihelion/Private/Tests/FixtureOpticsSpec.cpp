#include "Misc/AutomationTest.h"

#include "HAL/IConsoleManager.h"

#include "FixtureColor.h"
#include "FixtureOptics.h"
#include "FixturePersonality.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What each element of a moving head's optical train makes of its gate's image, and what of the light it lets through.
 * The images as the shaders draw them are looked at in captures: these run without a renderer.
 */
BEGIN_DEFINE_SPEC(FFixtureOpticsSpec, "Perihelion.FixtureOptics", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The rig's moving head.
 */
const Perihelion::FFixturePersonality& Profile = Perihelion::Personalities::Profile;

/**
 * The image of a head's train for its channels and the positions its mechanics report.
 */
Perihelion::FixtureOptics::FHeadImage Image(const Perihelion::FFixtureState& State) const
{
	return Perihelion::FixtureOptics::ImageFor(State, Profile);
}

/**
 * Tests that a colour is another, each channel to a 255th.
 */
void TestColor(const FString& What, const FLinearColor& Actual, const FLinearColor& Expected)
{
	TestTrue(FString::Printf(TEXT("%s: %s is %s"), *What, *Actual.ToString(), *Expected.ToString()), Actual.Equals(Expected, 1.0f / 255.0f));
}

/**
 * How far apart the moments of these specs are sampled, seconds.
 */
static constexpr double OneMillisecond = 0.001;

/**
 * What a frame whose exposure ends on a moment sees of a strobe: its flash as a camera's exposure catches it.
 */
static double LevelAt(const Perihelion::EShutterMode Mode, const double Rate, const int32 Head, const double Seconds)
{
	return Perihelion::FixtureOptics::FlashIn(Mode, Rate, Head, Seconds, Perihelion::FixtureOptics::ExposureSeconds).Light;
}

/**
 * The share of a second's frames, every millisecond, at which a strobe is open more than half.
 */
static double OpenShare(const Perihelion::EShutterMode Mode, const double Rate, const int32 Head, const double From)
{
	int32 Open = 0;

	for (int32 Millisecond = 0; Millisecond < 1000; ++Millisecond)
	{
		Open += Perihelion::FixtureOptics::FlashIn(Mode, Rate, Head, From + Millisecond / 1000.0, OneMillisecond).Light > 0.5 ? 1 : 0;
	}

	return Open / 1000.0;
}

END_DEFINE_SPEC(FFixtureOpticsSpec)

void FFixtureOpticsSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::FixtureOptics;

	Describe(TEXT("FlashIn"), [this]() {
		It(TEXT("holds a steady shutter, and a strobe with no rate, open"), [this]() {
			TestEqual(TEXT("Steady"), LevelAt(EShutterMode::Steady, 10.0, 0, 3.21), 1.0);
			TestEqual(TEXT("Strobe at 0 Hz"), LevelAt(EShutterMode::Strobe, 0.0, 0, 3.21), 1.0);
		});

		It(TEXT("flashes evenly at its rate, each flash a fiftieth of a second, shown whole by a frame that saw any of it"), [this]() {
			// At 10 Hz a flash starts every tenth of a second: a frame
			// exposed within one is lit, a frame between two is dark.
			TestEqual(TEXT("A frame inside the flash from 1 s"), LevelAt(EShutterMode::Strobe, 10.0, 0, 1.0 + ExposureSeconds + 0.001), 1.0, 1e-9);
			TestEqual(TEXT("A frame between flashes"), LevelAt(EShutterMode::Strobe, 10.0, 0, 1.06), 0.0, 1e-9);
			TestEqual(TEXT("A frame whose exposure ends half its length into a flash"), LevelAt(EShutterMode::Strobe, 10.0, 0, 1.0 + ExposureSeconds / 2.0), 1.0, 1e-9);
			TestEqual(TEXT("Open share at 10 Hz"), OpenShare(EShutterMode::Strobe, 10.0, 0, 2.0), 10.0 * FlashSeconds, 0.02);
			TestEqual(TEXT("Open share at 20 Hz"), OpenShare(EShutterMode::Strobe, 20.0, 0, 2.0), 20.0 * FlashSeconds, 0.02);
		});

		It(TEXT("flashes three times a second 334 ms apart, as closely as the limit on flicker lets them follow each other"), [this]() {
			// The sixtieth flash begins at 20.04 s, where sixty thirds of a second would have it at 20.
			TestEqual(TEXT("Twenty seconds on"), LevelAt(EShutterMode::Strobe, 3.0, 0, 20.01), 0.0, 1e-9);
			TestEqual(TEXT("On the sixtieth flash"), LevelAt(EShutterMode::Strobe, 3.0, 0, 20.05), 1.0, 1e-9);
		});

		It(TEXT("flashes at random moments around its rate, the same at the same show time and apart between heads"), [this]() {
			TestEqual(TEXT("Open share at 5 Hz"), OpenShare(EShutterMode::RandomStrobe, 5.0, 7, 10.0), 5.0 * FlashSeconds, 0.03);

			int32 Apart = 0;
			int32 Repeated = 0;

			for (int32 Millisecond = 0; Millisecond < 2000; ++Millisecond)
			{
				const double Seconds = 30.0 + Millisecond / 1000.0;
				const double Level = LevelAt(EShutterMode::RandomStrobe, 5.0, 7, Seconds);
				Repeated += Level == LevelAt(EShutterMode::RandomStrobe, 5.0, 7, Seconds);
				Apart += Level != LevelAt(EShutterMode::RandomStrobe, 5.0, 8, Seconds);
			}

			TestEqual(TEXT("Moments that repeat"), Repeated, 2000);
			TestTrue(FString::Printf(TEXT("Moments at which two heads differ, %d"), Apart), Apart > 20);
		});

		It(TEXT("pulses: snaps open and closes over the period, or opens over it and snaps closed"), [this]() {
			TestEqual(TEXT("Pulse close a quarter in"), LevelAt(EShutterMode::PulseClose, 1.0, 0, 5.25), 0.75, 0.01);
			TestEqual(TEXT("Pulse close at the end"), LevelAt(EShutterMode::PulseClose, 1.0, 0, 5.95), 0.05, 0.01);
			TestEqual(TEXT("Pulse open a quarter in"), LevelAt(EShutterMode::PulseOpen, 1.0, 0, 5.25), 0.25, 0.01);
		});
	});

	Describe(TEXT("The colour wheel"), [this]() {
		It(TEXT("fills the gate with one filter on a slot, which needs no image"), [this]() {
			FFixtureState State;
			State.ColorWheel = 1.0;
			const FHeadImage Red = Image(State);

			TestFalse(TEXT("Shaped"), Red.bIsShaped);
			TestColor(TEXT("The light's colour"), Red.Envelope, Profile.ColorWheel[0].Transmission);
		});

		It(TEXT("splits the gate between two filters, the next slot's coming in from the right"), [this]() {
			FFixtureState State;
			State.ColorWheel = 1.5;
			const FHeadImage Split = Image(State);
			const FLinearColor Red = Profile.ColorWheel[0].Transmission;
			const FLinearColor Blue = Profile.ColorWheel[1].Transmission;

			TestTrue(TEXT("Shaped"), Split.bIsShaped);
			TestColor(TEXT("Left of the centre"), TransmissionAt(Split, FVector2D(-0.4, 0.2)) * Split.Envelope, Red);
			TestColor(TEXT("Right of the centre"), TransmissionAt(Split, FVector2D(0.4, -0.2)) * Split.Envelope, Blue);

			State.ColorWheel = 1.25;
			const FHeadImage Quarter = Image(State);
			TestColor(TEXT("A quarter in, left of the boundary"), TransmissionAt(Quarter, FVector2D(0.4, 0.0)) * Quarter.Envelope, Red);
			TestColor(TEXT("A quarter in, right of the boundary"), TransmissionAt(Quarter, FVector2D(0.6, 0.0)) * Quarter.Envelope, Blue);
		});

		It(TEXT("lets neither half pass more than all of a band"), [this]() {
			FFixtureState State;
			State.ColorWheel = 3.5;
			const FHeadImage Split = Image(State);

			TestTrue(TEXT("Near half within the envelope"), Split.NearColor.GetMax() <= 1.0f && Split.FarColor.GetMax() <= 1.0f);
			TestColor(TEXT("The envelope"), Split.Envelope,
				FLinearColor(FMath::Max(Profile.ColorWheel[2].Transmission.R, Profile.ColorWheel[3].Transmission.R), FMath::Max(Profile.ColorWheel[2].Transmission.G, Profile.ColorWheel[3].Transmission.G),
					FMath::Max(Profile.ColorWheel[2].Transmission.B, Profile.ColorWheel[3].Transmission.B)));
		});
	});

	Describe(TEXT("The iris"), [this]() {
		It(TEXT("closes to a tenth of the gate's diameter, passing a hundredth of its flux, without an image"), [this]() {
			FFixtureState State;
			State.Iris = 0.0;
			const FHeadImage Closed = Image(State);

			TestEqual(TEXT("Radius, gate radii"), Closed.IrisRadius, 0.1, 1e-9);
			TestEqual(TEXT("Flux share"), FluxShare(Closed), 0.01, 0.002);
			TestFalse(TEXT("Shaped"), Closed.bIsShaped);
			TestEqual(TEXT("Open flux share"), FluxShare(Image(FFixtureState())), 1.0, 0.01);
		});
	});

	Describe(TEXT("The framing blades"), [this]() {
		It(TEXT("cut the field in half with the top blade halfway in, square to its edge"), [this]() {
			FFixtureState State;
			State.Framing[0].Insertion = 0.5;
			const FHeadImage Cut = Image(State);

			TestTrue(TEXT("Shaped"), Cut.bIsShaped);
			TestEqual(TEXT("Above the centre"), TransmissionAt(Cut, FVector2D(0.1, 0.3)).R, 0.0f);
			TestEqual(TEXT("Below the centre"), TransmissionAt(Cut, FVector2D(0.1, -0.3)).R, 1.0f);
			TestEqual(TEXT("Flux share"), FluxShare(Cut), 0.5, 0.01);
		});

		It(TEXT("leave the image alone when out, and turn with their angle and the module"), [this]() {
			TestFalse(TEXT("Blades out, shaped"), Image(FFixtureState()).bIsShaped);

			FFixtureState State;
			State.Framing[0].Insertion = 0.5;
			State.Framing[0].Angle = 20.0;
			const FHeadImage Turned = Image(State);
			TestEqual(TEXT("Right, a little above the centre"), TransmissionAt(Turned, FVector2D(0.5, 0.1)).R, 1.0f);
			TestEqual(TEXT("Left, a little above the centre"), TransmissionAt(Turned, FVector2D(-0.5, 0.1)).R, 0.0f);

			State.Framing[0].Angle = 0.0;
			State.FramingRotation = 90.0;
			const FHeadImage Rotated = Image(State);
			TestEqual(TEXT("The module turned a quarter: left of the centre"), TransmissionAt(Rotated, FVector2D(-0.3, 0.1)).R, 0.0f);
			TestEqual(TEXT("The module turned a quarter: right of the centre"), TransmissionAt(Rotated, FVector2D(0.3, 0.1)).R, 1.0f);
		});

		It(TEXT("close the gate with all four in"), [this]() {
			FFixtureState State;

			for (FFramingBlade& Blade : State.Framing)
			{
				Blade.Insertion = 1.0;
			}

			TestEqual(TEXT("Flux share"), FluxShare(Image(State)), 0.0, 1e-6);
		});
	});

	Describe(TEXT("The prisms"), [this]() {
		It(TEXT("set a circular prism's three images 120 degrees apart at its spread, keeping the flux"), [this]() {
			FFixtureState State;
			State.Prism = EPrism::Circular;
			State.PrismInsertion = 1.0;
			State.PrismAngle = 30.0;
			const FHeadImage Three = Image(State);
			const TArray<FVector2D, TInlineAllocator<LinearPrismFacets>> Centres = FacetCentres(Three);

			TestTrue(TEXT("Shaped"), Three.bIsShaped);

			if (!TestEqual(TEXT("Images"), Centres.Num(), 3))
			{
				return;
			}

			for (int32 Facet = 0; Facet < 3; ++Facet)
			{
				const FVector2D& Centre = Centres[Facet];
				const FVector2D& Next = Centres[(Facet + 1) % 3];
				TestEqual(FString::Printf(TEXT("Image %d's distance from the axis"), Facet), Centre.Size(), CircularPrismSpread, 1e-9);
				TestEqual(FString::Printf(TEXT("Image %d's angle to the next, degrees"), Facet), FMath::RadiansToDegrees(FMath::Acos(Centre.GetSafeNormal() | Next.GetSafeNormal())), 120.0, 1e-6);
			}

			TestEqual(TEXT("The first image at the prism's angle, degrees"), FMath::RadiansToDegrees(FMath::Atan2(Centres[0].Y, Centres[0].X)), 30.0, 1e-6);
			TestEqual(TEXT("Field radius"), Three.FieldRadius, 1.0 + CircularPrismSpread, 0.05);
			TestEqual(TEXT("Flux share"), FluxShare(Three), 1.0, 0.01);
			TestEqual(TEXT("An image's centre carries a third"), TransmissionAt(Three, Centres[0] * 1.6).G, 1.0f / 3.0f, 1e-4f);
		});

		It(TEXT("set a linear prism's four images in a row"), [this]() {
			FFixtureState State;
			State.Prism = EPrism::Linear;
			State.PrismInsertion = 1.0;
			const TArray<FVector2D, TInlineAllocator<LinearPrismFacets>> Centres = FacetCentres(Image(State));

			if (!TestEqual(TEXT("Images"), Centres.Num(), 4))
			{
				return;
			}

			for (int32 Facet = 1; Facet < 4; ++Facet)
			{
				const FVector2D Step = Centres[Facet] - Centres[Facet - 1];
				TestTrue(FString::Printf(TEXT("Image %d's step from the last, %s"), Facet, *Step.ToString()), Step.Equals(FVector2D(LinearPrismPitch, 0.0), 1e-9));
			}

			const FVector2D Middle = (Centres[0] + Centres[3]) / 2.0;
			TestTrue(FString::Printf(TEXT("The row centred on the axis, %s"), *Middle.ToString()), Middle.Equals(FVector2D::ZeroVector, 1e-9));
		});

		It(TEXT("fade the facets' images in as the arm swings across the beam from half its travel, the rest making the plain image"), [this]() {
			FFixtureState State;
			State.Prism = EPrism::Circular;
			State.PrismInsertion = 0.5;
			const FHeadImage Edge = Image(State);
			TestEqual(TEXT("At the beam's edge, the share through the prism"), Edge.PrismShare, 0.0, 1e-9);
			TestFalse(TEXT("At the beam's edge, shaped"), Edge.bIsShaped);

			State.PrismInsertion = 0.75;
			const FHeadImage Half = Image(State);
			const FVector2D OutAlongFirst = FacetCentres(Half)[0].GetSafeNormal() * 1.35;
			TestEqual(TEXT("Half way across, the share through the prism"), Half.PrismShare, 0.5, 1e-9);
			TestTrue(TEXT("Half way across, shaped"), Half.bIsShaped);
			TestEqual(TEXT("Half way across, the flux"), FluxShare(Half), 1.0, 0.01);
			// Past the gate's edge only the first facet's image lies:
			// it carries a third of the half that crosses the prism.
			TestEqual(TEXT("Half way across, past the gate on the first facet's image"), TransmissionAt(Half, OutAlongFirst).G, 0.5f / 3.0f, 1e-4f);

			State.PrismInsertion = 1.0;
			TestEqual(TEXT("All the way in, the share through the prism"), Image(State).PrismShare, 1.0, 1e-9);
		});
	});

	Describe(TEXT("The frosts and the focus"), [this]() {
		It(TEXT("spread a frost's light by its paddle's angle at the zoom"), [this]() {
			FFixtureState State;
			State.Zoom = 10.0;
			State.HeavyFrost = 1.0;
			const FHeadImage Heavy = Image(State);
			// The 5 degree paddle's spread as a Gaussian's deviation (its
			// full width at half maximum over 2.355), at a 10 degree zoom.
			const double Expected = FMath::Tan(FMath::DegreesToRadians(5.0 / 2.3548)) / FMath::Tan(FMath::DegreesToRadians(5.0));

			TestEqual(TEXT("Frosted share"), Heavy.FrostShare, 1.0, 1e-9);
			TestEqual(TEXT("Spread, gate radii"), Heavy.FrostBlur, Expected, 1e-3);
			TestTrue(TEXT("The field grows past the gate"), Heavy.FieldRadius > 1.0 + 2.0 * Expected);
			TestFalse(TEXT("An open frosted gate needs no image"), Heavy.bIsShaped);

			State.HeavyFrost = 0.5;
			TestEqual(TEXT("A paddle half in frosts half the light"), Image(State).FrostShare, 0.5, 1e-9);
		});

		It(TEXT("throw few images over the whole zoom under a frost, each field holding all the light with little margin"), [this]() {
			FFixtureState State;
			State.RotatingGobo = 3;
			State.HeavyFrost = 1.0;
			TSet<float> Fields;

			for (int32 Step = 0; Step <= 220; ++Step)
			{
				State.Zoom = 8.0 + 0.1 * Step;
				const FHeadImage Frosted = Image(State);
				const double Reach = Frosted.IrisRadius + 2.5 * Frosted.FrostBlur;
				TestTrue(FString::Printf(TEXT("At %.1f degrees, a field of %.3f for a light that reaches %.3f"), State.Zoom, Frosted.FieldRadius, Reach), Frosted.FieldRadius > Reach && Frosted.FieldRadius < 1.12 * Reach);
				Fields.Add(ImageVectors(Frosted)[0].R);
			}

			TestTrue(FString::Printf(TEXT("%d images over 221 zooms"), Fields.Num()), Fields.Num() < 10);
		});

		It(TEXT("blur the image by the lens's defocus, nothing at the focus"), [this]() {
			TestEqual(TEXT("At the focus"), DefocusDegrees(20.0, 20.0, Profile), 0.0, 1e-9);
			// The 180 mm lens's radius times the difference of the reciprocal distances.
			TestEqual(TEXT("Half the focus"), DefocusDegrees(10.0, 20.0, Profile), FMath::RadiansToDegrees(FMath::Atan(0.09 * 0.05)), 1e-6);
			TestEqual(TEXT("Twice the focus"), DefocusDegrees(40.0, 20.0, Profile), FMath::RadiansToDegrees(FMath::Atan(0.09 * 0.025)), 1e-6);
		});

		It(TEXT("blur a pool as its lens is focused, sharp to a texel where it is on the surface, and leave the image as it is"), [this]() {
			FFixtureState State;
			State.Zoom = 14.0;
			State.RotatingGobo = 3;
			State.FocusDistance = 16.7;
			const FHeadImage Focused = Image(State);
			TestEqual(TEXT("30 cm short of the surface, the pool's blur"), PoolBlurFor(Focused, State, 16.4, Profile).Defocus, 0.0f);

			State.FocusDistance = 6.0;
			const FHeadImage Pulled = Image(State);
			// Half the lens's defocus is its deviation: 9 cm times the difference of
			// the reciprocal distances, over the field's radius at a 14 degree zoom.
			const double Expected = 0.5 * 0.09 * (1.0 / 6.0 - 1.0 / 16.4) / FMath::Tan(FMath::DegreesToRadians(7.0)) / Pulled.FieldRadius;
			TestEqual(TEXT("Pulled to 6 m, the pool's blur"), static_cast<double>(PoolBlurFor(Pulled, State, 16.4, Profile).Defocus), Expected, Expected * 0.1);
			TestTrue(TEXT("The image drawn is the same"), FMemory::Memcmp(ImageVectors(Focused).GetData(), ImageVectors(Pulled).GetData(), sizeof(FImageVectors)) == 0);
		});

		It(TEXT("blur a pool by the frost's spread and share, in shares of its field"), [this]() {
			FFixtureState State;
			State.Zoom = 14.0;
			State.RotatingGobo = 3;
			State.HeavyFrost = 0.5;
			State.FocusDistance = 16.4;
			const FHeadImage Frosted = Image(State);
			const FPoolBlur Blur = PoolBlurFor(Frosted, State, 16.4, Profile);

			TestEqual(TEXT("The frosted share"), static_cast<double>(Blur.FrostShare), 0.5, 0.01);
			TestEqual(TEXT("The frost's spread"), static_cast<double>(Blur.FrostSpread), Frosted.FrostBlur / Frosted.FieldRadius, 0.1 * Frosted.FrostBlur / Frosted.FieldRadius);
		});
	});

	Describe(TEXT("The gobo wheels and the animation wheel"), [this]() {
		It(TEXT("put a rotating gobo in at its angle"), [this]() {
			FFixtureState State;
			State.RotatingGobo = 3;
			State.RotatingGoboAngle = 45.0;
			const FHeadImage Leaves = Image(State);

			TestTrue(TEXT("Shaped"), Leaves.bIsShaped);
			TestEqual(TEXT("Gobo"), Leaves.RotatingGobo, 3);
			TestEqual(TEXT("Angle"), Leaves.RotatingGoboDegrees, 45.0);
		});

		It(TEXT("show a static wheel between two gobos as two halves, the wheel turning round"), [this]() {
			FFixtureState State;
			State.StaticGobo = 2.5;
			const FHeadImage Between = Image(State);
			TestTrue(TEXT("Shaped"), Between.bIsShaped);
			TestEqual(TEXT("Leading gobo"), Between.StaticGobo, 2);
			TestEqual(TEXT("The next gobo's share"), Between.StaticGoboShare, 0.5, 1e-9);

			State.StaticGobo = 6.5;
			const FHeadImage Round = Image(State);
			TestEqual(TEXT("Past the last gobo, leading"), Round.StaticGobo, 6);
			TestEqual(TEXT("Past the last gobo, the open slot's share"), Round.StaticGoboShare, 0.5, 1e-9);

			TestFalse(TEXT("The open slot, shaped"), Image(FFixtureState()).bIsShaped);
		});

		It(TEXT("bring the animation wheel in from out of the gate, standing where its mechanics turned it"), [this]() {
			FFixtureState State;
			TestEqual(TEXT("Out, the centre"), Image(State).AnimationCentre, AnimationCentreOut, 1e-9);

			State.AnimationWheel = 1.0;
			State.AnimationWheelSpeed = 90.0;
			State.AnimationWheelAngle = 200.0;
			const FHeadImage In = Image(State);
			TestEqual(TEXT("In, the centre"), In.AnimationCentre, AnimationCentreIn, 1e-9);
			TestEqual(TEXT("The reported angle, whatever the speed"), In.AnimationDegrees, 200.0, 1e-9);
			TestTrue(TEXT("Shaped"), In.bIsShaped);
		});
	});

	Describe(TEXT("The engine's light function atlas"), [this]() {
		It(TEXT("has a colour slot as fine as a tile for every tile of the heads' images and every region of the wall at once"), [this]() {
			/**
			 * A console variable's whole number, as `Config/DefaultEngine.ini` sets it for the run.
			 */
			const auto Read = [this](const TCHAR* Name) {
				const IConsoleVariable* const Variable = IConsoleManager::Get().FindConsoleVariable(Name);
				TestNotNull(FString(Name), Variable);
				return Variable ? Variable->GetInt() : 0;
			};

			TestTrue(TEXT("Slots for the heads' tiles"), FMath::Square(Read(TEXT("r.LightFunctionAtlas.Size"))) >= LightFunctionSlots);
			TestTrue(TEXT("A slot's texels, at least a tile's"), Read(TEXT("r.LightFunctionAtlas.SlotResolution")) >= ImageTileTexels);
			TestEqual(TEXT("The atlas's format, colour"), Read(TEXT("r.LightFunctionAtlas.Format")), 1);
		});
	});
}

#endif

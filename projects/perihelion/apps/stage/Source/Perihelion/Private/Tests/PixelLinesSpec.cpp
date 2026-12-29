#include "Misc/AutomationTest.h"

#include "ConfettiCannons.h"
#include "HallLayout.h"
#include "PixelLines.h"
#include "StrobeField.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The pixel lines against the design sheet (`projects/perihelion/docs/design-sheet/roof-lights.md#decision-25`): where
 * their tubes hang, what a pattern shows along a line and the light it gives.
 */
BEGIN_DEFINE_SPEC(FPixelLinesSpec, "Perihelion.PixelLines", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A millimetre in metres.
 */
static constexpr double Millimetre = 0.001;

/**
 * Whether what hangs at a point, as far round it as given, would meet a tube of a line.
 */
static bool MeetsTube(const double X, const double Z, const double Reach)
{
	using namespace Perihelion;

	for (int32 Line = 0; Line < PixelLineCount; ++Line)
	{
		for (int32 Tube = 0; Tube < PixelTubesPerLine; ++Tube)
		{
			const FVector Middle = PixelLines::MiddleOf(Line, Tube);

			if (PixelLines::HasTube(Line, Tube) && FMath::Abs(Middle.X - X) < Reach + PixelLines::DiffuserWidth / 2.0 && FMath::Abs(Middle.Z - Z) < Reach + 0.5)
			{
				return true;
			}
		}
	}

	return false;
}

/**
 * Whether a place without a tube lies between two points of the line at an x.
 */
static bool StandsApart(const double X, const double From, const double To)
{
	using namespace Perihelion;

	const int32 Line = FMath::RoundToInt32(X / PixelLines::LineSpacing + (PixelLineCount - 1) / 2.0);

	for (int32 Tube = FMath::FloorToInt32(From - PixelLines::FirstZ); Tube <= FMath::FloorToInt32(To - PixelLines::FirstZ); ++Tube)
	{
		if (!PixelLines::HasTube(Line, Tube))
		{
			return true;
		}
	}

	return false;
}

/**
 * The places along a line, a pixel apart, that show more than a tenth of full.
 */
static TArray<double> LitOf(const Perihelion::FPixelTubeState& State)
{
	TArray<double> Lit;

	for (int32 Pixel = 0; Pixel < Perihelion::PixelTubesPerLine * Perihelion::PixelLines::PixelsPerTube; ++Pixel)
	{
		const double Along = (Pixel + 0.5) * Perihelion::PixelLines::PixelPitch;

		if (Perihelion::PixelLines::ColorAt(State, Along).R > 0.1f)
		{
			Lit.Add(Along);
		}
	}

	return Lit;
}

/**
 * Where the light of a pattern begins and ends along a line, metres; two zeros where it shows none.
 */
static TPair<double, double> LitSpanOf(const Perihelion::FPixelTubeState& State)
{
	const TArray<double> Lit = LitOf(State);

	return Lit.IsEmpty() ? TPair<double, double>(0.0, 0.0) : TPair<double, double>(Lit[0], Lit.Last());
}

/**
 * All lines' tubes in one state.
 */
static TArray<Perihelion::FPixelTubeState> AllIn(const Perihelion::FPixelTubeState& State)
{
	TArray<Perihelion::FPixelTubeState> Tubes;
	Tubes.Init(State, Perihelion::PixelTubeCount);

	return Tubes;
}

/**
 * A frame whose every tube is in one state.
 */
static Perihelion::FShowFrame AllLit(const Perihelion::FPixelTubeState& State)
{
	Perihelion::FShowFrame Frame;

	for (Perihelion::FPixelTubeState& Tube : Frame.PixelTubes)
	{
		Tube = State;
	}

	return Frame;
}

END_DEFINE_SPEC(FPixelLinesSpec)

void FPixelLinesSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::PixelLines;

	Describe(TEXT("The layout"), [this]() {
		It(TEXT("hangs 482 tubes of a metre in seven lines from over the stage to the back, each under a beam of the grid and six metres from every spine LED"), [this]() {
			TestEqual(TEXT("Tubes"), TubeCount(), 482);
			TestEqual(TEXT("Pixels"), TubeCount() * PixelsPerTube, 24100);
			TestEqual(TEXT("The first line's first"), MiddleOf(0, 0), FVector(-36.0, 22.26, -12.7), Millimetre);
			TestEqual(TEXT("The last's last"), MiddleOf(PixelLineCount - 1, PixelTubesPerLine - 1), FVector(36.0, 22.26, 73.3), Millimetre);

			for (int32 Line = 0; Line < PixelLineCount; ++Line)
			{
				const double X = AcrossOf(Line);
				TestTrue(FString::Printf(TEXT("A beam over the line at x %.0f"), X), HallLayout::RiggingBeams().Contains(X));

				for (const double Spine : VenueLayout::Spines())
				{
					TestTrue(FString::Printf(TEXT("The line at x %.0f stands off the spine LED at %.0f"), X, Spine), FMath::Abs(Spine - X) > 6.0 - Millimetre);
				}
			}
		});

		It(TEXT("leaves out the two tubes a strobe's light would come down on, and hangs one on either side of them"), [this]() {
			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				const FVector Face = StrobeField::FaceOf(Strobe);
				const FVector Crossing = Face + StrobeField::Beam() * ((Height - Face.Y) / StrobeField::Beam().Y);

				TestFalse(FString::Printf(TEXT("A tube within half a metre of the light at %s"), *Crossing.ToCompactString()), MeetsTube(Crossing.X, Crossing.Z, 0.5));
				TestTrue(FString::Printf(TEXT("A tube within a metre and a half of it, at %s"), *Crossing.ToCompactString()), MeetsTube(Crossing.X, Crossing.Z, 1.5));
			}
		});

		It(TEXT("runs unbroken over the stage for 17 metres but for what hangs there"), [this]() {
			for (const int32 Line : {0, PixelLineCount - 1})
			{
				for (int32 Tube = 0; Tube < 17; ++Tube)
				{
					TestTrue(FString::Printf(TEXT("Tube %d of line %d"), Tube, Line), HasTube(Line, Tube));
				}

				TestFalse(TEXT("The first strobe's gap"), HasTube(Line, 17));
			}
		});

		It(TEXT("runs no tube through a hoist's chain, a baffle's frame or a confetti cannon, and hangs every one under the roof's trusses and carriers"), [this]() {
			for (const VenueLayout::FHoist& Hoist : VenueLayout::Hoists())
			{
				TestFalse(FString::Printf(TEXT("Through the hoist at %s"), *Hoist.Anchor.ToCompactString()), MeetsTube(Hoist.Anchor.X, Hoist.Anchor.Z, 0.1));
			}

			for (const FVector& Cannon : ConfettiCannons::Cannons())
			{
				TestFalse(FString::Printf(TEXT("Through the cannon at %s"), *Cannon.ToCompactString()), MeetsTube(Cannon.X, Cannon.Z, 0.25));
			}

			for (const VenueLayout::FPanel& Baffle : VenueLayout::Baffles())
			{
				const bool bReachesTubes = Baffle.Centre.Y + Baffle.Height / 2.0 + 0.05 > Height - TubeHeight;

				for (int32 Stile = -5; Stile <= 5; ++Stile)
				{
					TestFalse(FString::Printf(TEXT("Through the stile at x %d of the baffle at z %.1f"), 6 * Stile, Baffle.Centre.Z), bReachesTubes && MeetsTube(6.0 * Stile, Baffle.Centre.Z - 0.07, 0.08));
				}
			}

			TestTrue(TEXT("Under the carrier beams"), Height + TubeHeight < VenueLayout::RoofHeight - 0.213);

			for (const VenueLayout::FTruss& Truss : VenueLayout::Trusses())
			{
				if (FMath::IsNearlyEqual(Truss.Type.Length, VenueLayout::RoofTrussLength, Millimetre))
				{
					TestTrue(FString::Printf(TEXT("Under the roof truss at z %.1f"), Truss.Centre.Z), Height + TubeHeight < Truss.Centre.Y - VenueLayout::TrussSection(Truss.Type.Section).Height / 2.0);
				}
			}
		});

		It(TEXT("hangs the battens on a wire every three metres or so, each past every carrier beam, roof truss and strobe, and feeds every run of them"), [this]() {
			TArray<FVector> All(Wires());
			All.Append(Feeds());
			TestTrue(TEXT("There are wires and leads"), !Wires().IsEmpty() && !Feeds().IsEmpty());

			for (const FVector& Wire : All)
			{
				const int32 Line = FMath::RoundToInt32(Wire.X / LineSpacing + (PixelLineCount - 1) / 2.0);
				TestTrue(FString::Printf(TEXT("%s ends on a tube's batten"), *Wire.ToCompactString()), HasTube(Line, FMath::FloorToInt32(Wire.Z - FirstZ)));
				TestFalse(FString::Printf(TEXT("%s in a roof truss"), *Wire.ToCompactString()), VenueLayout::HangsFromRoofTruss(Wire.Z));

				for (const double Z : VenueLayout::Carriers())
				{
					TestTrue(FString::Printf(TEXT("%s beside the carrier at %.2f"), *Wire.ToCompactString(), Z), FMath::Abs(Wire.Z - Z) > 0.25);
				}

				for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
				{
					const FVector Place = StrobeField::PlaceOf(Strobe);
					TestTrue(FString::Printf(TEXT("%s beside the strobe at %s"), *Wire.ToCompactString(), *Place.ToCompactString()), FMath::Abs(Wire.X - Place.X) > 1.0 || FMath::Abs(Wire.Z - Place.Z) > 0.3);
				}
			}

			for (int32 Index = 1; Index < Wires().Num(); ++Index)
			{
				const FVector& Last = Wires()[Index - 1];
				const FVector& Next = Wires()[Index];
				// A batten ends at a place left out, and the next one begins behind it.
				const bool bIsBay = Last.X == Next.X && !StandsApart(Last.X, Last.Z, Next.Z);
				TestTrue(FString::Printf(TEXT("%s is within four metres of %s"), *Next.ToCompactString(), *Last.ToCompactString()), !bIsBay || Next.Z - Last.Z < 4.0);
			}

			TestTrue(TEXT("A lead for every twenty metres"), Feeds().Num() * 20 >= TubeCount());
		});

		It(TEXT("parts the lines into 28 stretches for their lights, each tube in one of them"), [this]() {
			int32 Tubes = 0;

			for (const PixelLines::FStretch& Stretch : Stretches())
			{
				Tubes += Stretch.Tubes;
				TestTrue(TEXT("No longer than 22 m"), Stretch.Length <= 22.0);
			}

			TestEqual(TEXT("Stretches"), Stretches().Num(), 28);
			TestEqual(TEXT("Tubes"), Tubes, TubeCount());
		});
	});

	Describe(TEXT("What a pattern shows"), [this]() {
		It(TEXT("runs a runner of its length down the line at its speed from the stage's end, and up it from the back's under 0"), [this]() {
			const FPixelTubeState Runner{.Level = 1.0, .Source = EPixelLineSource::Runner, .Length = 8.0, .Speed = 20.0, .Tail = 0.0, .SinceStart = 2.0};
			const TPair<double, double> Lit = LitSpanOf(Runner);

			TestEqual(TEXT("Its tail's end"), Lit.Key, 32.0, 2.0 * PixelPitch);
			TestEqual(TEXT("Its head"), Lit.Value, 40.0, 2.0 * PixelPitch);

			FPixelTubeState Back = Runner;
			Back.Speed = -20.0;
			TestEqual(TEXT("Its head the other way"), LitSpanOf(Back).Key, LineLength - 40.0, 2.0 * PixelPitch);

			FPixelTubeState Started = Runner;
			Started.SinceStart = 0.0;
			TestEqual(TEXT("Lit as it starts"), LitOf(Started).Num(), 0);

			FPixelTubeState Gone = Runner;
			Gone.SinceStart = 5.0;
			TestEqual(TEXT("Lit once it has left the line"), LitOf(Gone).Num(), 0);
		});

		It(TEXT("lets the next runner follow at its spacing, with none ahead of the first"), [this]() {
			const FPixelTubeState Train{.Level = 1.0, .Source = EPixelLineSource::Runner, .Length = 5.0, .Spacing = 20.0, .Speed = 10.0, .Tail = 0.0, .SinceStart = 5.0};

			TestEqual(TEXT("Runners' metres"), LitOf(Train).Num() * PixelPitch, 15.0, 0.1);
			TestEqual(TEXT("The first's head"), LitSpanOf(Train).Value, 50.0, 2.0 * PixelPitch);
		});

		It(TEXT("fades a runner's tail out behind its head"), [this]() {
			const FPixelTubeState Runner{.Level = 1.0, .Source = EPixelLineSource::Runner, .Length = 10.0, .Speed = 10.0, .Tail = 1.0, .SinceStart = 4.0};

			TestEqual(TEXT("At the head"), ColorAt(Runner, 39.99).R, 1.0f, 0.01f);
			TestEqual(TEXT("Half down it"), ColorAt(Runner, 35.0).R, 0.25f, 0.01f);
			TestEqual(TEXT("At its end"), ColorAt(Runner, 30.01).R, 0.0f, 0.01f);
		});

		It(TEXT("waves between its two colours and comes round every length of it"), [this]() {
			const FPixelTubeState Wave{.Level = 0.5, .Color = FLinearColor::Red, .SecondColor = FLinearColor::Blue, .Source = EPixelLineSource::Wave, .Length = 20.0, .Speed = 5.0, .SinceStart = 4.0};

			TestTrue(TEXT("On its crest"), ColorAt(Wave, 40.0).Equals(FLinearColor::Red * 0.5f, 0.001f));
			TestTrue(TEXT("In its trough"), ColorAt(Wave, 30.0).Equals(FLinearColor::Blue * 0.5f, 0.001f));
		});
	});

	Describe(TEXT("The pixels the faces read"), [this]() {
		It(TEXT("holds each line's pixels in a row of its own, the first at the stage's end, and nothing where no tube hangs"), [this]() {
			using namespace PixelLineLayout;

			TArray<FPixelTubeState> Tubes = AllIn({});
			Tubes[PlaceIn(2, 10)] = {.Level = 0.5, .Color = FLinearColor::Green};
			Tubes[PlaceIn(3, 17)] = {.Level = 1.0};
			const TArray<FFloat16Color> Texels = TexelsOf(Tubes);
			int32 Lit = 0;

			for (int32 Texel = 0; Texel < PixelLinePixels * PixelLineRows; ++Texel)
			{
				Lit += Texels[Texel].G.GetFloat() > 0.0f ? 1 : 0;
			}

			TestEqual(TEXT("A line's length to the faces"), PixelLineMetres, static_cast<float>(LineLength));
			TestEqual(TEXT("Lit pixels"), Lit, PixelsPerTube);
			TestEqual(TEXT("The tube's first"), Texels[2 * PixelLinePixels + 10 * PixelsPerTube].G.GetFloat(), 0.5f, 0.001f);
			TestEqual(TEXT("Its last"), Texels[2 * PixelLinePixels + 11 * PixelsPerTube - 1].G.GetFloat(), 0.5f, 0.001f);
			TestEqual(TEXT("Their mean"), Texels[(PixelLineRows + 2) * PixelLinePixels + 10 * PixelsPerTube / PixelLineMean].G.GetFloat(), 0.5f, 0.001f);
		});

		It(TEXT("holds the level of the screens' picture in alpha, for the faces to draw"), [this]() {
			TArray<FPixelTubeState> Tubes = AllIn({});
			Tubes[PlaceIn(1, 0)] = {.Level = 0.15, .Source = EPixelLineSource::Screens};
			const FFloat16Color First = TexelsOf(Tubes)[PixelLineLayout::PixelLinePixels];

			TestEqual(TEXT("Alpha"), First.A.GetFloat(), 0.15f, 0.001f);
			TestEqual(TEXT("Red"), First.R.GetFloat(), 0.0f);
		});
	});

	Describe(TEXT("The light"), [this]() {
		It(TEXT("gives 181,000 lm with every line at full white, 375 lm and 125 cd a metre"), [this]() {
			const FShowFrame Frame = AllLit({.Level = 1.0});
			TestEqual(TEXT("Lumens"), static_cast<double>(FluxOf(Frame).GetLuminance()), 180750.0, 100.0);

			double Candelas = 0.0;

			for (const PixelLines::FStretch& Stretch : Stretches())
			{
				Candelas += CandelasOf(Stretch, Frame).GetLuminance();
			}

			TestEqual(TEXT("Candela straight down"), Candelas, 60250.0, 50.0);
		});

		It(TEXT("throws the light of the wall's picture where the lines show the screens, whatever the other panels show"), [this]() {
			FShowFrame Frame = AllLit({.Level = 1.0, .Source = EPixelLineSource::Screens});
			// A red wall that is a quarter of the panels, beside green battens that are the rest.
			Frame.Picture.Groups[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Wall)] = FLinearColor(0.25f, 0.0f, 0.0f, 0.25f);
			Frame.Picture.Groups[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Battens)] = FLinearColor(0.0f, 0.75f, 0.0f, 0.75f);
			FLinearColor Candelas = FLinearColor::Black;

			for (const PixelLines::FStretch& Stretch : Stretches())
			{
				Candelas += CandelasOf(Stretch, Frame);
			}

			TestEqual(TEXT("Red lumens"), FluxOf(Frame).R, 180750.0f, 100.0f);
			TestEqual(TEXT("Green lumens"), FluxOf(Frame).G, 0.0f);
			TestEqual(TEXT("Red candela"), Candelas.R, 60250.0f, 50.0f);
			TestEqual(TEXT("Green candela"), Candelas.G, 0.0f);
		});

		It(TEXT("counts for the limit on flicker by the share of the lines a line is"), [this]() {
			const FShowFrame Frame = AllLit({.Level = 1.0});
			double Sum = 0.0;

			for (int32 Line = 0; Line < PixelLineCount; ++Line)
			{
				Sum += ShareOf(Frame, Line);
			}

			TestEqual(TEXT("All of them"), Sum, 1.0, 0.001);
			TestTrue(TEXT("A line with more tubes left out counts for less"), ShareOf(Frame, 1) < ShareOf(Frame, 0));
		});
	});
}

#endif

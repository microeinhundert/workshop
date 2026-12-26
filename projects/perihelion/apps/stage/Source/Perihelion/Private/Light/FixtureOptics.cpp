#include "FixtureOptics.h"

#include "Math/RandomStream.h"

#include "FixtureColor.h"
#include "RigLights.h"

namespace Perihelion::FixtureOptics
{
	namespace
	{
		/**
		 * The vector parameters' names, in `ImageVectors`' order.
		 */
		const TCHAR* const VectorNames[ImageVectorCount] = {TEXT("Field"), TEXT("NearColour"), TEXT("FarColour"), TEXT("Rotating"), TEXT("Static"), TEXT("Animation"), TEXT("Prism"), TEXT("Blade0"), TEXT("Blade1"), TEXT("Blade2"), TEXT("Blade3")};

		/**
		 * The slots of the static wheel, the open one among them.
		 */
		constexpr int32 StaticSlots = 7;

		/**
		 * A share closer than this to 0 or 1 is taken as there: a 512th of a slot's travel.
		 */
		constexpr double SettledShare = 1.0 / 512.0;

		/**
		 * The full width at half maximum of a Gaussian over its deviation, which turns a frost's published angle into
		 * the spread it blurs by.
		 */
		constexpr double HalfMaximumWidths = 2.3548;

		/**
		 * How far apart the field radii of frosted images are, each this many times the next smaller: a tile gives up
		 * less than a tenth of its texels to the margin.
		 */
		constexpr double FrostedFieldStep = 1.09;

		/**
		 * The normals of the four framing blades before the module turns: top, right, bottom and left, clockwise as the
		 * head looks down its beam.
		 */
		const FVector2D BladeNormals[4] = {{0.0, 1.0}, {1.0, 0.0}, {0.0, -1.0}, {-1.0, 0.0}};

		/**
		 * The Rec. 709 luminance of a colour.
		 */
		double Luminance(const FLinearColor& Color)
		{
			return 0.2126 * Color.R + 0.7152 * Color.G + 0.0722 * Color.B;
		}

		/**
		 * An angle in degrees wrapped to [0, 360).
		 */
		double Wrapped(const double Degrees)
		{
			const double Turned = FMath::Fmod(Degrees, 360.0);
			return Turned < 0.0 ? Turned + 360.0 : Turned;
		}

		/**
		 * A value rounded to a step, so values a tile cannot tell apart are equal.
		 */
		float Rounded(const double Value, const double Step)
		{
			return static_cast<float>(FMath::RoundToDouble(Value / Step) * Step);
		}

		/**
		 * A blur's spread over the field's radius, 0 within half a texel of the tile, which shows none of it.
		 */
		float VisibleSpread(const double Spread)
		{
			constexpr double HalfTexel = 1.0 / ImageTileTexels;

			return Spread < HalfTexel ? 0.0f : static_cast<float>(Spread);
		}

		/**
		 * Whether two spreads look the same side by side: within a quarter of each other, and neither none where the
		 * other is some.
		 */
		bool IsLikeSpread(const float A, const float B)
		{
			constexpr float Alike = 1.25f;

			return FMath::Max(A, B) <= Alike * FMath::Min(A, B);
		}

		/**
		 * The colour of each band as a share of an envelope, 0 where the envelope passes none of it.
		 */
		FLinearColor ShareOf(const FLinearColor& Color, const FLinearColor& Envelope)
		{
			return FLinearColor(Envelope.R > 0.0f ? Color.R / Envelope.R : 0.0f, Envelope.G > 0.0f ? Color.G / Envelope.G : 0.0f, Envelope.B > 0.0f ? Color.B / Envelope.B : 0.0f);
		}

		/**
		 * The gate's soft edge closed down to the iris: 1 within the flat share of its radius, falling to 0 at its edge
		 * (`StageBeamProfile`).
		 */
		double Aperture(const double Radius, const double Iris)
		{
			return 1.0 - FMath::SmoothStep(Iris * RigLights::FlatShare, Iris, Radius);
		}

		/**
		 * The latest flash of a length that shows between two moments, of those that start at the moments `Start(k)`
		 * of the cycles of a rate: how much of it one exposure catches at most, and when it began. Between two flashes
		 * it is dark, and belongs to the one before.
		 */
		template <typename FStart> FFlash LatestFlash(const double From, const double To, const double Hertz, const double Flash, const FStart& Start)
		{
			for (int64 Cycle = FMath::FloorToInt64(To * Hertz); Cycle >= FMath::FloorToInt64(From * Hertz) - 1; --Cycle)
			{
				const double Begins = Start(Cycle);

				if (Begins <= To)
				{
					const bool bIsShowing = Begins + Flash > From;
					return {.Light = bIsShowing ? FMath::Min(Flash / ExposureSeconds, 1.0) : 0.0, .BeganAt = Begins};
				}
			}

			return {.Light = 0.0};
		}

		/**
		 * The integral of a sawtooth that climbs from 0 to 1 over each unit of phase, from 0 to a phase.
		 */
		double SawtoothIntegral(const double Phase)
		{
			const double Whole = FMath::FloorToDouble(Phase);
			const double Part = Phase - Whole;
			return Whole / 2.0 + Part * Part / 2.0;
		}

		/**
		 * The images a prism makes: one where there is none.
		 */
		int32 FacetsOf(const EPrism Prism)
		{
			switch (Prism)
			{
				case EPrism::Circular:
					return CircularPrismFacets;

				case EPrism::Linear:
					return LinearPrismFacets;

				default:
					return 1;
			}
		}

		/**
		 * How far a prism sets its outermost image's centre from the axis, gate radii.
		 */
		double PrismReachOf(const EPrism Prism)
		{
			switch (Prism)
			{
				case EPrism::Circular:
					return CircularPrismSpread;

				case EPrism::Linear:
					return LinearPrismPitch * (LinearPrismFacets - 1) / 2.0;

				default:
					return 0.0;
			}
		}

		/**
		 * A facet's image's centre before the prism turns, gate radii: a circular prism's round the axis, a linear
		 * one's in a row.
		 */
		FVector2D UnturnedFacet(const EPrism Prism, const int32 Facet, const int32 Facets)
		{
			switch (Prism)
			{
				case EPrism::Circular:
					return FVector2D(CircularPrismSpread, 0.0).GetRotated(360.0 * Facet / Facets);

				case EPrism::Linear:
					return FVector2D((Facet - 0.5 * (Facets - 1)) * LinearPrismPitch, 0.0);

				default:
					return FVector2D::ZeroVector;
			}
		}
	}

	TConstArrayView<const TCHAR*> ImageVectorNames()
	{
		return VectorNames;
	}

	int32 GoboTile(const bool bIsRotating, const int32 Gobo)
	{
		return Gobo <= 0 ? -1 : (bIsRotating ? 0 : 6) + Gobo - 1;
	}

	FFlash FlashIn(const EShutterMode Mode, const double Rate, const int32 Head, const double Seconds, const double Span)
	{
		if (Mode == EShutterMode::Steady || Rate <= 0.0)
		{
			return FFlash();
		}

		const double Hertz = 1.0 / FlashLimits::PeriodOf(FMath::Min(Rate, Personalities::Profile.FastestStrobe));
		const double From = Seconds - Span;
		const double Flash = FMath::Min(FlashSeconds, 0.5 / Hertz);

		switch (Mode)
		{
			case EShutterMode::Strobe:
				return LatestFlash(From, Seconds, Hertz, Flash, [Hertz](const int64 Cycle) {
					return static_cast<double>(Cycle) / Hertz;
				});

			case EShutterMode::RandomStrobe:
				// Each cycle's flash at a moment of its own within it, drawn from a stream seeded by the head and the
				// cycle, so a show time always flashes alike and heads flash apart.
				return LatestFlash(From, Seconds, Hertz, Flash, [Hertz, Flash, Head](const int64 Cycle) {
					const FRandomStream Stream(static_cast<int32>(HashCombineFast(GetTypeHash(Head), GetTypeHash(Cycle))));
					return (static_cast<double>(Cycle) + Stream.GetFraction() * (1.0 - Flash * Hertz)) / Hertz;
				});

			case EShutterMode::PulseClose:
			case EShutterMode::PulseOpen:
			{
				// The mean of the sawtooth over the span: the shutter snaps open and closes over the period, or opens
				// over it and snaps closed.
				const double Opening = (SawtoothIntegral(Seconds * Hertz) - SawtoothIntegral(From * Hertz)) / (Span * Hertz);
				return {.Light = Mode == EShutterMode::PulseOpen ? Opening : 1.0 - Opening, .BeganAt = FMath::FloorToDouble(Seconds * Hertz) / Hertz};
			}

			default:
				return FFlash();
		}
	}

	FHeadImage ImageFor(const FFixtureState& State, const FFixturePersonality& Personality)
	{
		FHeadImage Image;
		const double TanHalfZoom = FMath::Tan(FMath::DegreesToRadians(FMath::Clamp(State.Zoom, Personality.NarrowestZoom, Personality.WidestZoom) / 2.0));

		// The colour wheel: one filter on a slot, the two either side of the boundary between slots.
		const TPair<int32, double> Slots = FixtureColor::WheelSlots(Personality, State.ColorWheel);
		const int32 ColorSlots = Personality.ColorWheel.Num() + 1;
		const bool bIsNext = Slots.Value > 1.0 - SettledShare;
		const FLinearColor Near = FixtureColor::SlotFilter(Personality, bIsNext ? (Slots.Key + 1) % ColorSlots : Slots.Key);
		const FLinearColor Far = FixtureColor::SlotFilter(Personality, (Slots.Key + 1) % ColorSlots);
		Image.ColorShare = Slots.Value < SettledShare || bIsNext ? 0.0 : Slots.Value;
		Image.Envelope = Image.ColorShare > 0.0 ? FLinearColor(FMath::Max(Near.R, Far.R), FMath::Max(Near.G, Far.G), FMath::Max(Near.B, Far.B)) : Near;
		Image.NearColor = ShareOf(Near, Image.Envelope);
		Image.FarColor = Image.ColorShare > 0.0 ? ShareOf(Far, Image.Envelope) : Image.NearColor;

		// The rotating wheel: its gobo, turned with its holder.
		Image.RotatingGobo = FMath::Clamp(State.RotatingGobo, 0, Personality.RotatingGobos.Num());
		Image.RotatingGoboDegrees = Image.RotatingGobo > 0 ? Wrapped(State.RotatingGoboAngle) : 0.0;

		// The static wheel: the slot whose aperture leads and the next's share, the wheel turning round.
		const double Static = FMath::Fmod(State.StaticGobo, static_cast<double>(StaticSlots));
		const double StaticWrapped = Static < 0.0 ? Static + StaticSlots : Static;
		const double StaticShare = StaticWrapped - FMath::FloorToDouble(StaticWrapped);
		const int32 StaticLeading = FMath::FloorToInt32(StaticWrapped) % StaticSlots;
		Image.StaticGobo = StaticShare > 1.0 - SettledShare ? (StaticLeading + 1) % StaticSlots : StaticLeading;
		Image.StaticGoboShare = StaticShare < SettledShare || StaticShare > 1.0 - SettledShare ? 0.0 : StaticShare;

		// The animation wheel: in from above the gate, where the mechanics have turned it.
		Image.AnimationCentre = FMath::Lerp(AnimationCentreOut, AnimationCentreIn, FMath::Clamp(State.AnimationWheel, 0.0, 1.0));
		Image.AnimationDegrees = Wrapped(State.AnimationWheelAngle);

		// The prism, named once its arm is half in, when it reaches the beam's edge, and covering more of the beam as
		// the arm swings on.
		Image.Prism = State.Prism;
		Image.Facets = FacetsOf(Image.Prism);
		Image.PrismDegrees = Image.Prism == EPrism::None ? 0.0 : Wrapped(State.PrismAngle);
		Image.PrismShare = Image.Prism == EPrism::None ? 0.0 : FMath::Clamp(2.0 * State.PrismInsertion - 1.0, 0.0, 1.0);

		// The framing blades: each edge turns about its own middle by its angle, and the module turns them all.
		bool bIsFramed = false;
		Image.IrisRadius = Personality.SmallestIris + (1.0 - Personality.SmallestIris) * FMath::Clamp(State.Iris, 0.0, 1.0);

		for (int32 Blade = 0; Blade < 4; ++Blade)
		{
			const double Insertion = FMath::Clamp(State.Framing[Blade].Insertion, 0.0, 1.0);
			const double Angle = FMath::DegreesToRadians(State.Framing[Blade].Angle);
			const double Offset = 1.0 - 2.0 * Insertion;
			Image.Blades[Blade].Normal = BladeNormals[Blade].GetRotated(FMath::RadiansToDegrees(Angle) + State.FramingRotation);
			Image.Blades[Blade].Offset = Insertion > 0.0 ? Offset * FMath::Cos(Angle) : 1.0;
			bIsFramed |= Image.Blades[Blade].Offset < Image.IrisRadius;
		}

		// The frosts: each spreads the share of the light it covers by its angle (a full width at half maximum), the
		// two together by the mean of their spreads' squares.
		const double Light = FMath::Clamp(State.LightFrost, 0.0, 1.0);
		const double Heavy = FMath::Clamp(State.HeavyFrost, 0.0, 1.0);
		const double LightBlur = FMath::Tan(FMath::DegreesToRadians(Personality.LightFrostDegrees / HalfMaximumWidths)) / TanHalfZoom;
		const double HeavyBlur = FMath::Tan(FMath::DegreesToRadians(Personality.HeavyFrostDegrees / HalfMaximumWidths)) / TanHalfZoom;
		Image.FrostShare = 1.0 - (1.0 - Light) * (1.0 - Heavy);
		Image.FrostBlur = Light + Heavy > 0.0 ? FMath::Sqrt((Light * FMath::Square(LightBlur) + Heavy * FMath::Square(HeavyBlur)) / (Light + Heavy)) : 0.0;

		// How far the image reaches: the iris's disc, moved out by the prism, spread by the frosts.
		const double PrismReach = PrismReachOf(Image.Prism);
		const double FrostReach = Image.FrostShare > 0.0 ? 2.5 * Image.FrostBlur : 0.0;
		const double Reach = Image.IrisRadius + PrismReach + FrostReach + 0.02;
		// A frost's spread in gate radii goes with the zoom, so its field widens by steps: the margin past the light is
		// dark, and heads zoomed a little apart then throw one image.
		Image.FieldRadius = Image.FrostShare > 0.0 ? FMath::Pow(FrostedFieldStep, FMath::CeilToDouble(FMath::LogX(FrostedFieldStep, Reach))) : Reach;

		const bool bIsAnimated = Image.AnimationCentre < AnimationCentreOut - 1e-3;
		Image.bIsShaped = Image.ColorShare > 0.0 || Image.RotatingGobo > 0 || Image.StaticGobo > 0 || Image.StaticGoboShare > 0.0 || bIsAnimated || Image.PrismShare > 0.0 || bIsFramed;

		// The disc: the iris's soft-edged gate, and the frosted share of it spread by a Gaussian, whose peak falls as
		// the light spreads (a disc of radius r blurred by a deviation s keeps 1 - exp(-r^2 / 2s^2) of its peak).
		const double Iris = Image.IrisRadius;
		const double Blur = Image.FrostBlur;
		Image.DiscInner = FMath::Lerp(Iris * RigLights::FlatShare, FMath::Max(0.0, Iris - 1.5 * Blur), Image.FrostShare);
		Image.DiscOuter = FMath::Lerp(Iris, Iris + 2.0 * Blur, Image.FrostShare);
		Image.DiscPeak = Blur > 0.0 ? 1.0 - Image.FrostShare * FMath::Exp(-FMath::Square(Iris) / (2.0 * FMath::Square(Blur))) : 1.0;

		return Image;
	}

	FImageVectors ImageVectors(const FHeadImage& Image)
	{
		// Lengths to a thousandth of the gate, shares and colours to a 1024th, angles to a thousandth of a radian
		// (0.06°): below a texel of the tile.
		constexpr double Length = 1e-3;
		constexpr double Share = 1.0 / 1024.0;
		constexpr double Radians = 1e-3;

		/**
		 * A colour as a parameter, each band rounded as a share.
		 */
		const auto Colour = [Share](const FLinearColor& Color) {
			return FLinearColor(Rounded(Color.R, Share), Rounded(Color.G, Share), Rounded(Color.B, Share), 0.0f);
		};

		FImageVectors Vectors(InPlace, FLinearColor::Transparent);
		Vectors[0] = FLinearColor(Rounded(Image.FieldRadius, Length), Rounded(Image.IrisRadius, Length), Rounded(Image.ColorShare, Share), 0.0f);
		Vectors[1] = Colour(Image.NearColor);
		Vectors[2] = Colour(Image.ColorShare > 0.0 ? Image.FarColor : Image.NearColor);
		Vectors[3] = FLinearColor(static_cast<float>(GoboTile(true, Image.RotatingGobo)), Image.RotatingGobo > 0 ? Rounded(FMath::DegreesToRadians(Image.RotatingGoboDegrees), Radians) : 0.0f, 0.0f, 0.0f);
		Vectors[4] = FLinearColor(static_cast<float>(GoboTile(false, Image.StaticGobo)), static_cast<float>(GoboTile(false, (Image.StaticGobo + 1) % StaticSlots)), Rounded(Image.StaticGoboShare, Share), 0.0f);
		const bool bIsAnimated = Image.AnimationCentre < AnimationCentreOut - 1e-3;
		Vectors[5] = FLinearColor(Rounded(Image.AnimationCentre, Length), bIsAnimated ? Rounded(FMath::DegreesToRadians(Image.AnimationDegrees), Radians) : 0.0f, 0.0f, 0.0f);
		const bool bHasPrism = Image.PrismShare > 0.0;
		const float PrismShare = Rounded(Image.PrismShare, Share);
		Vectors[6] = bHasPrism ? FLinearColor(static_cast<float>(Image.Facets), Rounded(FMath::DegreesToRadians(Image.PrismDegrees), Radians), Image.Prism == EPrism::Linear ? -PrismShare : PrismShare, 0.0f) : FLinearColor(1.0f, 0.0f, 0.0f, 0.0f);

		for (int32 Blade = 0; Blade < 4; ++Blade)
		{
			const FBladeEdge& Edge = Image.Blades[Blade];
			const bool bIsIn = Edge.Offset < Image.IrisRadius;
			Vectors[7 + Blade] = bIsIn ? FLinearColor(Rounded(Edge.Normal.X, Length), Rounded(Edge.Normal.Y, Length), Rounded(Edge.Offset, Length), 0.0f) : FLinearColor(0.0f, 1.0f, 2.0f, 0.0f);
		}

		return Vectors;
	}

	TArray<FVector2D, TInlineAllocator<LinearPrismFacets>> FacetCentres(const FHeadImage& Image)
	{
		TArray<FVector2D, TInlineAllocator<LinearPrismFacets>> Centres;

		for (int32 Facet = 0; Facet < Image.Facets; ++Facet)
		{
			Centres.Add(UnturnedFacet(Image.Prism, Facet, Image.Facets).GetRotated(Image.PrismDegrees));
		}

		return Centres;
	}

	FLinearColor TransmissionAt(const FHeadImage& Image, const FVector2D& Point)
	{
		/**
		 * What the gate itself passes at a point of it, before the prism: the iris, the blades and the colour split.
		 */
		const auto Gate = [&Image](const FVector2D& InGate) {
			double Pass = Aperture(InGate.Size(), Image.IrisRadius);

			for (const FBladeEdge& Blade : Image.Blades)
			{
				Pass *= (InGate | Blade.Normal) > Blade.Offset ? 0.0 : 1.0;
			}

			const bool bIsFar = Image.ColorShare > 0.0 && InGate.X > 1.0 - 2.0 * Image.ColorShare;
			return (bIsFar ? Image.FarColor : Image.NearColor) * static_cast<float>(Pass);
		};

		// The facets' images share what crosses the prism; what passes beside it makes the plain image.
		FLinearColor Faceted = FLinearColor::Black;

		for (const FVector2D& Centre : FacetCentres(Image))
		{
			Faceted += Gate(Point - Centre);
		}

		FLinearColor Sum = Faceted * static_cast<float>(Image.PrismShare / Image.Facets) + Gate(Point) * static_cast<float>(1.0 - Image.PrismShare);
		Sum.A = 1.0f;
		return Sum;
	}

	double FluxShare(const FHeadImage& Image)
	{
		// The share is the ratio of two integrals: the image's over its field and the open gate's over its own.
		constexpr int32 Steps = 400;
		const double Envelope = Luminance(Image.Envelope);

		/**
		 * The integral of a value over the square that reaches `Reach` gate radii from the axis, summed on a fine grid.
		 */
		const auto Integral = [](const double Reach, const auto& Value) {
			const double Step = 2.0 * Reach / Steps;
			double Sum = 0.0;

			for (int32 Row = 0; Row < Steps; ++Row)
			{
				for (int32 Column = 0; Column < Steps; ++Column)
				{
					Sum += Value(FVector2D(-Reach + (Column + 0.5) * Step, -Reach + (Row + 0.5) * Step));
				}
			}

			return Sum * Step * Step;
		};

		const double Passed = Envelope > 0.0 ? Integral(Image.FieldRadius,
												   [&Image, Envelope](const FVector2D& Point) {
			return Luminance(TransmissionAt(Image, Point) * Image.Envelope) / Envelope;
		})
											 : 0.0;
		const double Open = Integral(1.0, [](const FVector2D& Point) {
			return Aperture(Point.Size(), 1.0);
		});

		return Passed / Open;
	}

	double DefocusDegrees(const double ThrowMetres, const double FocusMetres, const FFixturePersonality& Personality)
	{
		return FMath::RadiansToDegrees(FMath::Atan(Personality.LensRadius() * FMath::Abs(1.0 / FMath::Max(ThrowMetres, 0.01) - 1.0 / FMath::Max(FocusMetres, 0.01))));
	}

	FPoolBlur PoolBlurFor(const FHeadImage& Image, const FFixtureState& State, const double ThrowMetres, const FFixturePersonality& Personality)
	{
		const double TanHalfZoom = FMath::Tan(FMath::DegreesToRadians(FMath::Clamp(State.Zoom, Personality.NarrowestZoom, Personality.WidestZoom) / 2.0));
		// Out of focus the lens lands each point of the image as an even disc of its own light, whose deviation is half
		// its radius.
		const double Defocus = 0.5 * FMath::Tan(FMath::DegreesToRadians(DefocusDegrees(ThrowMetres, State.FocusDistance, Personality))) / (TanHalfZoom * Image.FieldRadius);

		return {.Defocus = VisibleSpread(Defocus), .FrostShare = static_cast<float>(Image.FrostShare), .FrostSpread = Image.FrostShare > 0.0 ? VisibleSpread(Image.FrostBlur / Image.FieldRadius) : 0.0f};
	}

	bool FPoolBlur::IsLike(const FPoolBlur& Other) const
	{
		constexpr float LikeShare = 1.0f / 16.0f;

		return IsLikeSpread(Defocus, Other.Defocus) && IsLikeSpread(FrostSpread, Other.FrostSpread) && FMath::Abs(FrostShare - Other.FrostShare) <= LikeShare;
	}

	float FPoolBlur::Apart(const FPoolBlur& Other) const
	{
		return FMath::Abs(Defocus - Other.Defocus) + FMath::Abs(FrostShare * FrostSpread - Other.FrostShare * Other.FrostSpread);
	}
}

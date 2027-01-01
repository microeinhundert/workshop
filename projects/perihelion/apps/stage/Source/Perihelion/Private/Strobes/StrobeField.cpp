#include "StrobeField.h"

#include "FixtureOptics.h"

namespace Perihelion::StrobeField
{
	namespace
	{
		/**
		 * The share of an axis' intensity that is left off it, by where half and a tenth of it are left: flat over the
		 * middle and steep at the edge, as a reflector or a diode's lens leaves it.
		 */
		double FallAt(const double Degrees, const double Half, const double Tenth)
		{
			const double Steepness = FMath::Loge(FMath::Loge(10.0) / FMath::Loge(2.0)) / FMath::Loge(Tenth / Half);

			return FMath::Exp(-FMath::Loge(2.0) * FMath::Pow(FMath::Abs(Degrees) / Half, Steepness));
		}

		/**
		 * The strides a sparkle walks the field in, each without a divisor in common with its 56 strobes.
		 */
		constexpr int32 SparkleStrides[] = {5, 9, 11, 13, 17, 19, 23, 27, 29, 31, 33, 37, 39, 43, 45, 47, 51};

		/**
		 * How much later than the first of a line a place on it follows, as a
		 * share of a spread that runs up the line, or down it where it is under 0.
		 */
		double DelayAt(const int32 Place, const int32 Count, const double Spread)
		{
			const double Along = static_cast<double>(Place) / (Count - 1);

			return Spread >= 0.0 ? Along * Spread : (Along - 1.0) * Spread;
		}

		/**
		 * The light a flash shows a time after it began and a span before, 0 to 1: all of it while it holds, and what
		 * is left of its tail at the span's beginning after that.
		 */
		double LightAfter(const FStrobeState& State, const double SinceBegan, const double Span)
		{
			const double Before = SinceBegan - Span;

			if (Before < State.FlashSeconds)
			{
				return FMath::Min(State.FlashSeconds / FixtureOptics::ExposureSeconds, 1.0);
			}

			const double Died = State.TailSeconds > 0.0 ? (Before - State.FlashSeconds) / State.TailSeconds : 1.0;

			return FMath::Square(FMath::Max(1.0 - Died, 0.0));
		}

		/**
		 * Which of a row's lights a column's strobe shines through: its own where there
		 * is one for each, one of three for the sides and the middle, or the only one.
		 */
		int32 PartOf(const int32 Column, const int32 LightsPerRow)
		{
			if (LightsPerRow >= StrobeColumnCount)
			{
				return Column;
			}

			if (LightsPerRow < 3 || Column < 2)
			{
				return 0;
			}

			return Column < 5 ? 1 : 2;
		}
	}

	FLinearColor White()
	{
		return FLinearColor::MakeFromColorTemperature(static_cast<float>(WhiteKelvin));
	}

	double FanAt(const FFan& Fan, const double Off, const double Round)
	{
		if (Off >= 90.0)
		{
			return 0.0;
		}

		const double Reach = FMath::Tan(FMath::DegreesToRadians(Off));
		const double Across = FMath::RadiansToDegrees(FMath::Atan(Reach * FMath::Abs(FMath::Cos(FMath::DegreesToRadians(Round)))));
		const double Along = FMath::RadiansToDegrees(FMath::Atan(Reach * FMath::Abs(FMath::Sin(FMath::DegreesToRadians(Round)))));

		return FallAt(Across, Fan.HalfAcross, Fan.TenthAcross) * FallAt(Along, Fan.HalfAlong, Fan.TenthAlong);
	}

	double FanToward(const FFan& Fan, const FVector& Way)
	{
		const FVector Axis = Beam();
		const FVector Along(0.0, Axis.Z, -Axis.Y);
		const FVector Unit = Way.GetSafeNormal();
		const double Off = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(Unit | Axis, -1.0, 1.0)));

		return FanAt(Fan, Off, FMath::RadiansToDegrees(FMath::Atan2(Unit | Along, Unit.X)));
	}

	double FanInProfile(const FFan& Fan, const FVector2D& Point)
	{
		return FanAt(Fan, Point.X * 180.0, 90.0 - (Point.Y - 0.5) * 360.0);
	}

	double CandelasPerLumen(const FFan& Fan)
	{
		// The flux of a candela on the axis: the fan over the half sphere before it, degree by degree.
		double Flux = 0.0;

		for (int32 Off = 0; Off < 90; ++Off)
		{
			const double Ring = FMath::Cos(FMath::DegreesToRadians(Off)) - FMath::Cos(FMath::DegreesToRadians(Off + 1.0));

			for (int32 Round = 0; Round < 90; ++Round)
			{
				Flux += FanAt(Fan, Off + 0.5, Round + 0.5) * Ring * UE_DOUBLE_TWO_PI / 90.0;
			}
		}

		return 1.0 / Flux;
	}

	FVector PlaceOf(const int32 Strobe)
	{
		return FVector((ColumnOf(Strobe) - (StrobeColumnCount - 1) / 2.0) * ColumnSpacing, AxisHeight, FirstRowZ + RowOf(Strobe) * RowSpacing);
	}

	FVector FaceOf(const int32 Strobe)
	{
		return PlaceOf(Strobe) + FaceReach * Beam();
	}

	FVector Beam()
	{
		const double Tilt = FMath::DegreesToRadians(TiltDegrees);

		return FVector(0.0, -FMath::Cos(Tilt), FMath::Sin(Tilt));
	}

	double DelayBeatsOf(const FStrobeState& State, const int32 Strobe)
	{
		return DelayAt(RowOf(Strobe), StrobeRowCount, State.SpreadAlong) + DelayAt(ColumnOf(Strobe), StrobeColumnCount, State.SpreadAcross);
	}

	FFlash FlashIn(const FStrobeState& State, const int32 Strobe, const double Span)
	{
		if (State.Mode == EStrobeMode::Steady)
		{
			return FFlash();
		}

		if (State.Mode == EStrobeMode::Sparkle)
		{
			if (State.Density <= 0.0 || State.SinceStart < 0.0)
			{
				return {.Light = 0.0};
			}

			// The field takes its turn a few strobes at a time, each once in a round and in a new order every round: a
			// round is a walk over the field in steps that share no divisor with its size.
			const int32 AtOnce = FMath::Clamp(FMath::RoundToInt32(State.Density * StrobeCount), 1, StrobeCount);
			const int32 Turns = FMath::DivideAndRoundUp(StrobeCount, AtOnce);
			const int64 Turn = FMath::FloorToInt64(State.SinceStart / State.FlashSeconds);
			const int64 Round = Turn / Turns;
			const FRandomStream Stream(static_cast<int32>(GetTypeHash(Round)));
			const int32 Stride = SparkleStrides[Stream.RandHelper(UE_ARRAY_COUNT(SparkleStrides))];
			const int32 Place = (Strobe * Stride + Stream.RandHelper(StrobeCount)) % StrobeCount;
			const int64 OwnTurn = Round * Turns + Place / AtOnce;
			const double Began = static_cast<double>(OwnTurn) * State.FlashSeconds;
			const double SinceBegan = State.SinceStart - Began;

			return {.Light = SinceBegan >= 0.0 && SinceBegan < State.FlashSeconds + State.TailSeconds ? LightAfter(State, SinceBegan, 0.0) : 0.0, .BeganAt = Began};
		}

		const double Since = State.SinceStart - DelayBeatsOf(State, Strobe) * State.BeatSeconds;

		if (Since < 0.0)
		{
			return {.Light = 0.0};
		}

		const double Period = State.Rate > 0.0 ? FlashLimits::PeriodOf(State.Rate) : TNumericLimits<double>::Max();
		const double SinceBegan = State.Rate > 0.0 ? FMath::Fmod(Since, Period) : Since;

		return {.Light = LightAfter(State, SinceBegan, Span), .BeganAt = State.SinceStart - SinceBegan};
	}

	FFlux AskedOf(const FStrobeState& State)
	{
		const double Segments = static_cast<double>(FMath::CountBits(static_cast<uint32>(State.Segments))) / StrobeSegmentCount;

		return {.Bar = BarLumens * FMath::Square(State.Intensity) * Segments, .Plates = State.Color * static_cast<float>(PlatesLumens * FMath::Square(State.Plates))};
	}

	FFlux ShownOf(const FStrobeState& State)
	{
		const FFlux Asked = AskedOf(State);

		return {.Bar = Asked.Bar * State.Flashed, .Plates = Asked.Plates * static_cast<float>(State.Flashed)};
	}

	double ShareOf(const FFlux& Flux)
	{
		// The bars are nine tenths of the field's light as it is trimmed, so they alone are its full light.
		return (Flux.Bar + Flux.Plates.GetLuminance()) / (BarLumens * StrobeCount);
	}

	TArray<FZone> ZonesOf(const int32 LightsPerRow)
	{
		TArray<FZone> Zones;

		for (int32 Row = 0; Row < StrobeRowCount; ++Row)
		{
			int32 Last = INDEX_NONE;

			for (int32 Column = 0; Column < StrobeColumnCount; ++Column)
			{
				const int32 Strobe = Row * StrobeColumnCount + Column;

				if (const int32 Part = PartOf(Column, LightsPerRow); Part != Last)
				{
					Zones.AddDefaulted();
					Last = Part;
				}

				Zones.Last().Strobes.Add(Strobe);
			}
		}

		for (FZone& Zone : Zones)
		{
			const FVector First = FaceOf(Zone.Strobes[0]);
			const FVector Final = FaceOf(Zone.Strobes.Last());
			Zone.Middle = (First + Final) / 2.0;
			Zone.Length = Final.X - First.X;
		}

		return Zones;
	}

	FLinearColor FluxOf(const TConstArrayView<FStrobeState> States)
	{
		FLinearColor Flux(0.0f, 0.0f, 0.0f, 0.0f);

		for (const FStrobeState& State : States)
		{
			const FFlux Shown = ShownOf(State);
			Flux += White() * static_cast<float>(Shown.Bar) + Shown.Plates;
		}

		return Flux;
	}

	FIntensity IntensityOf(const FStrobeState& State)
	{
		static const float BarCandelas = static_cast<float>(CandelasPerLumen(BarFan));
		static const float PlateCandelas = static_cast<float>(CandelasPerLumen(PlateFan));
		const FFlux Shown = ShownOf(State);

		return {.Bar = White() * (static_cast<float>(Shown.Bar) * BarCandelas), .Plates = Shown.Plates * PlateCandelas};
	}

	FZoneLight LightOf(const FZone& Zone, const TConstArrayView<FStrobeState> States)
	{
		FIntensity Together;

		for (const int32 Strobe : Zone.Strobes)
		{
			const FIntensity Shown = IntensityOf(States[Strobe]);
			Together.Bar += Shown.Bar;
			Together.Plates += Shown.Plates;
		}

		return {.Candelas = Together.Bar + Together.Plates, .bIsBars = Together.Bar.GetLuminance() >= Together.Plates.GetLuminance()};
	}

	FLightRays RaysOf(const int32 Strobe)
	{
		using namespace LightReachLayout;

		constexpr int32 TilesPerRow = ReachWidth / StrobeSamples;
		const FVector Axis = Beam();
		const FVector Across = FMath::Tan(FMath::DegreesToRadians(BarFan.TenthAcross)) * FVector::XAxisVector;
		const FVector Along = FMath::Tan(FMath::DegreesToRadians(BarFan.TenthAlong)) * FVector(0.0, Axis.Z, -Axis.Y);

		return {.Texel = FIntPoint(Strobe % TilesPerRow * StrobeSamples, StrobeRows + Strobe / TilesPerRow * StrobeSamples),
			.Size = FIntPoint(StrobeSamples, StrobeSamples),
			.Start = FaceOf(Strobe),
			.First = Axis - Across - Along,
			.Across = 2.0 * Across,
			.Up = 2.0 * Along};
	}
}

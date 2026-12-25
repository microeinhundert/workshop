#include "PixelLines.h"

#include "HallLayout.h"
#include "Image/ExposureRides.h"
#include "StrobeField.h"
#include "VenueLayout.h"

namespace Perihelion::PixelLines
{
	static_assert(PixelLineLayout::PixelLineRows == PixelLineCount && PixelLineLayout::PixelLinePixels % PixelTubesPerLine == 0, "The texture has a row for every line, and every tube as many of its texels.");

	namespace
	{
		/**
		 * The place left out for the frame of the baffle over the pit, whose stiles stand right under the inner beams.
		 */
		constexpr int32 BaffleTube = 14;

		/**
		 * How far off the centre line that baffle's frame reaches, metres.
		 */
		constexpr double BaffleReach = 30.0;

		/**
		 * How far a hoist's chain keeps off a tube, metres.
		 */
		constexpr double ChainRoom = 0.1;

		/**
		 * How far apart at most the wires hang along a batten, metres.
		 */
		constexpr double WireSpacing = 2.75;

		/**
		 * How far off its ends the first and the last hang, metres.
		 */
		constexpr double WireInset = 0.3;

		/**
		 * How many metres of tubes at most one lead feeds.
		 */
		constexpr double FedLength = 20.0;

		/**
		 * How far beside a wire a lead comes down, metres.
		 */
		constexpr double FeedBesideWire = 0.12;

		/**
		 * How far a wire keeps off the middle of a carrier beam, metres.
		 */
		constexpr double CarrierRoom = 0.27;

		/**
		 * How far it keeps off a strobe's tilt axis along the hall, metres.
		 */
		constexpr double StrobeRoom = 0.35;

		/**
		 * How close to the end of its run a wire is moved to pass something, metres.
		 */
		constexpr double RunMargin = 0.05;

		/**
		 * How many places of a tube its mean is taken over.
		 */
		constexpr int32 MeanReads = 4;

		/**
		 * How bright the screens' picture is on the mean at the opening's look, a share of full white.
		 */
		constexpr double OpeningPicture = 0.2;

		/**
		 * Tubes that follow each other on one line without a place left out.
		 */
		struct FRun
		{
			/**
			 * The line.
			 */
			int32 Line = 0;

			/**
			 * Where the run begins along the hall, metres.
			 */
			double Start = 0.0;

			/**
			 * Where it ends, metres.
			 */
			double End = 0.0;
		};

		/**
		 * Whether a tube would hang in the light of a strobe over it: where the middle of the light comes down, the
		 * tube it falls on and the nearer one beside it are left out.
		 */
		bool HangsUnderStrobe(const FVector& Middle)
		{
			const FVector Beam = StrobeField::Beam();

			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				const FVector Face = StrobeField::FaceOf(Strobe);
				const FVector Crossing = Face + Beam * ((Height - Face.Y) / Beam.Y);

				if (FMath::Abs(Crossing.X - Middle.X) < 1.0 && FMath::Abs(Crossing.Z - Middle.Z) < 1.0)
				{
					return true;
				}
			}

			return false;
		}

		/**
		 * Whether the chain of a hoist would run through a tube.
		 */
		bool MeetsHoist(const FVector& Middle)
		{
			return VenueLayout::Hoists().ContainsByPredicate([&Middle](const VenueLayout::FHoist& Hoist) {
				return FMath::Abs(Hoist.Anchor.X - Middle.X) < ChainRoom + DiffuserWidth / 2.0 && FMath::Abs(Hoist.Anchor.Z - Middle.Z) < ChainRoom + 0.5;
			});
		}

		/**
		 * Which places of all lines have a tube.
		 */
		const TStaticArray<bool, PixelTubeCount>& Hung()
		{
			static const TStaticArray<bool, PixelTubeCount> Found = [] {
				TStaticArray<bool, PixelTubeCount> Tubes(InPlace, true);

				for (int32 Place = 0; Place < PixelTubeCount; ++Place)
				{
					const int32 Tube = Place % PixelTubesPerLine;
					const FVector Middle = MiddleOf(Place / PixelTubesPerLine, Tube);
					const bool bIsInBaffle = Tube == BaffleTube && FMath::Abs(Middle.X) < BaffleReach;
					Tubes[Place] = !bIsInBaffle && !HangsUnderStrobe(Middle) && !MeetsHoist(Middle);
				}

				return Tubes;
			}();

			return Found;
		}

		/**
		 * Every line's runs, from the stage's end on.
		 */
		TArray<FRun> Runs()
		{
			TArray<FRun> Found;

			for (int32 Line = 0; Line < PixelLineCount; ++Line)
			{
				for (int32 Tube = 0; Tube < PixelTubesPerLine; ++Tube)
				{
					if (!HasTube(Line, Tube))
					{
						continue;
					}

					if (!HasTube(Line, Tube - 1))
					{
						Found.Add({.Line = Line, .Start = FirstZ + Tube});
					}

					Found.Last().End = FirstZ + Tube + 1.0;
				}
			}

			return Found;
		}

		/**
		 * Whether a wire of a line passes every carrier beam, roof truss and strobe at a place along the hall.
		 */
		bool IsClear(const int32 Line, const double Z)
		{
			const bool bIsUnderCarrier = VenueLayout::Carriers().ContainsByPredicate([Z](const double Carrier) {
				return FMath::Abs(Carrier - Z) < CarrierRoom;
			});

			for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
			{
				const FVector Place = StrobeField::PlaceOf(Strobe);

				if (FMath::Abs(Place.X - AcrossOf(Line)) < 1.0 && FMath::Abs(Place.Z - Z) < StrobeRoom)
				{
					return false;
				}
			}

			return !bIsUnderCarrier && !VenueLayout::HangsFromRoofTruss(Z);
		}

		/**
		 * The nearest place on a run to a wanted one where a wire passes all that hangs over it.
		 */
		double ClearOf(const FRun& Run, const double Wanted)
		{
			constexpr double Step = 0.05;
			constexpr int32 Steps = 40;

			for (int32 Off = 0; Off < Steps; ++Off)
			{
				for (const double Side : {1.0, -1.0})
				{
					const double Z = Wanted + Side * Off * Step;

					if (Z > Run.Start + RunMargin && Z < Run.End - RunMargin && IsClear(Run.Line, Z))
					{
						return Z;
					}
				}
			}

			return Wanted;
		}

		/**
		 * How much of a runner's full light a place some metres behind its head has: all of it over its body, and less
		 * and less of it down its tail.
		 */
		double RunnerLight(const FPixelTubeState& State, const double Behind)
		{
			if (Behind < 0.0 || Behind >= State.Length)
			{
				return 0.0;
			}

			const double Body = State.Length * (1.0 - State.Tail);

			return Behind <= Body ? 1.0 : FMath::Square((State.Length - Behind) / (State.Length - Body));
		}

		/**
		 * The mean colour of the screens' picture, of a luminance as bright as it is.
		 */
		FLinearColor PictureOf(const FShowState& Show)
		{
			FScreenState Screens = Show.Screens;
			Screens.WallLevel = FScreenState().WallLevel;
			const double Brightness = FMath::Min(OpeningPicture * FExposureRides::ScreenBrightness(Screens), 1.0);

			return (Show.Palette.Primary + Show.Palette.Secondary) * static_cast<float>(0.5 * Brightness);
		}
	}

	bool HasTube(const int32 Line, const int32 Tube)
	{
		return Tube >= 0 && Tube < PixelTubesPerLine && Hung()[PlaceIn(Line, Tube)];
	}

	int32 TubeCount()
	{
		static const int32 Counted = [] {
			int32 Count = 0;

			for (const bool bIsHung : Hung())
			{
				Count += bIsHung ? 1 : 0;
			}

			return Count;
		}();

		return Counted;
	}

	FVector MiddleOf(const int32 Line, const int32 Tube)
	{
		return FVector(AcrossOf(Line), Height, FirstZ + Tube + 0.5);
	}

	TConstArrayView<FVector> Wires()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Points;

			for (const FRun& Run : Runs())
			{
				const double First = Run.Start + WireInset;
				const double Last = Run.End - WireInset;
				const int32 Bays = FMath::Max(FMath::CeilToInt32((Last - First) / WireSpacing), 1);

				for (int32 Wire = 0; Wire <= Bays; ++Wire)
				{
					Points.Add(FVector(AcrossOf(Run.Line), HallLayout::GridUnderside, ClearOf(Run, FMath::Lerp(First, Last, static_cast<double>(Wire) / Bays))));
				}
			}

			return Points;
		}();

		return Built;
	}

	TConstArrayView<FVector> Feeds()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Points;

			for (const FRun& Run : Runs())
			{
				const int32 Leads = FMath::CeilToInt32((Run.End - Run.Start) / FedLength);

				for (int32 Lead = 0; Lead < Leads; ++Lead)
				{
					const double At = Run.Start + WireInset + (Run.End - Run.Start) * Lead / Leads;
					Points.Add(FVector(AcrossOf(Run.Line) + BattenWidth / 4.0, HallLayout::GridUnderside, ClearOf(Run, At + FeedBesideWire)));
				}
			}

			return Points;
		}();

		return Built;
	}

	FLinearColor ColorAt(const FPixelTubeState& State, const double Along)
	{
		const float Level = static_cast<float>(State.Level * State.Passed);

		if (Level <= 0.0f || State.Source == EPixelLineSource::Screens)
		{
			return FLinearColor::Black;
		}

		if (State.Source == EPixelLineSource::Plain)
		{
			return State.Color * Level;
		}

		// How far the pattern has run past the place, the way it runs. One that stands has run the whole line.
		const double Way = State.Speed >= 0.0 ? Along : LineLength - Along;
		const double Run = State.Speed == 0.0 ? LineLength : FMath::Abs(State.Speed) * State.SinceStart;
		const double Behind = Run - Way;
		double Share = 0.0;

		if (State.Source == EPixelLineSource::Wave)
		{
			Share = 0.5 + 0.5 * FMath::Cos(UE_DOUBLE_TWO_PI * Behind / State.Length);
		}
		else if (State.Spacing > 0.0 && Behind > 0.0)
		{
			const double Apart = FMath::Max(State.Spacing, State.Length);
			Share = RunnerLight(State, Behind - Apart * FMath::FloorToDouble(Behind / Apart));
		}
		else
		{
			Share = RunnerLight(State, Behind);
		}

		return FMath::Lerp(State.SecondColor, State.Color, static_cast<float>(Share)) * Level;
	}

	FLinearColor MeanOf(const FPixelTubeState& State, const int32 Tube, const FShowState& Show)
	{
		if (State.Source == EPixelLineSource::Plain)
		{
			return ColorAt(State, Tube);
		}

		if (State.Source == EPixelLineSource::Screens)
		{
			return PictureOf(Show) * static_cast<float>(State.Level * State.Passed);
		}

		FLinearColor Sum = FLinearColor::Black;

		for (int32 Read = 0; Read < MeanReads; ++Read)
		{
			Sum += ColorAt(State, Tube + (Read + 0.5) / MeanReads);
		}

		return Sum * (1.0f / MeanReads);
	}

	FLinearColor AskedOf(const TConstArrayView<FPixelTubeState> Tubes, const int32 Line, const FShowState& Show)
	{
		FLinearColor Sum = FLinearColor::Black;

		for (int32 Tube = 0; Tube < PixelTubesPerLine; ++Tube)
		{
			const FPixelTubeState& State = Tubes[PlaceIn(Line, Tube)];

			if (State.Level > 0.0 && HasTube(Line, Tube))
			{
				Sum += MeanOf(State, Tube, Show);
			}
		}

		return Sum * (1.0f / static_cast<float>(TubeCount()));
	}

	double ShareOf(const TConstArrayView<FPixelTubeState> Tubes, const int32 Line, const FShowState& Show)
	{
		return AskedOf(Tubes, Line, Show).GetLuminance();
	}

	FLinearColor FluxOf(const FShowFrame& Frame)
	{
		FLinearColor Sum = FLinearColor::Black;

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			const FPixelTubeState& State = Frame.PixelTubes[Place];
			const int32 Tube = Place % PixelTubesPerLine;

			if (State.Level > 0.0 && HasTube(Place / PixelTubesPerLine, Tube))
			{
				Sum += MeanOf(State, Tube, Frame.Show);
			}
		}

		return Sum * static_cast<float>(LumensPerMetre);
	}

	TArray<FFloat16Color> TexelsOf(const TConstArrayView<FPixelTubeState> Tubes)
	{
		using namespace PixelLineLayout;

		TArray<FFloat16Color> Texels;
		Texels.Init(FFloat16Color(FLinearColor(0.0f, 0.0f, 0.0f, 0.0f)), PixelLinePixels * PixelLineRows * 2);

		for (int32 Line = 0; Line < PixelLineCount; ++Line)
		{
			for (int32 Tube = 0; Tube < PixelTubesPerLine; ++Tube)
			{
				const FPixelTubeState& State = Tubes[PlaceIn(Line, Tube)];

				if (State.Level <= 0.0 || State.Passed <= 0.0 || !HasTube(Line, Tube))
				{
					continue;
				}

				const bool bIsEven = State.Source == EPixelLineSource::Plain || State.Source == EPixelLineSource::Screens;
				const float Picture = State.Source == EPixelLineSource::Screens ? static_cast<float>(State.Level * State.Passed) : 0.0f;
				FLinearColor Color = ColorAt(State, Tube).CopyWithNewOpacity(Picture);
				FLinearColor Sum = FLinearColor(0.0f, 0.0f, 0.0f, 0.0f);

				for (int32 Pixel = 0; Pixel < PixelsPerTube; ++Pixel)
				{
					if (!bIsEven)
					{
						Color = ColorAt(State, Tube + (Pixel + 0.5) * PixelPitch).CopyWithNewOpacity(0.0f);
					}

					const int32 Along = Tube * PixelsPerTube + Pixel;
					Texels[Line * PixelLinePixels + Along] = FFloat16Color(Color);
					Sum += Color;

					if (Pixel % PixelLineMean == PixelLineMean - 1)
					{
						Texels[(PixelLineRows + Line) * PixelLinePixels + Along / PixelLineMean] = FFloat16Color(Sum * (1.0f / PixelLineMean));
						Sum = FLinearColor(0.0f, 0.0f, 0.0f, 0.0f);
					}
				}
			}
		}

		return Texels;
	}

	TConstArrayView<FStretch> Stretches()
	{
		static const TArray<FStretch> Built = [] {
			TArray<FStretch> Lights;

			for (int32 Index = 0; Index < LightCount; ++Index)
			{
				const int32 Part = Index % LightsPerLine;
				FStretch& Stretch = Lights.AddDefaulted_GetRef();
				Stretch.Line = Index / LightsPerLine;
				Stretch.First = PixelTubesPerLine * Part / LightsPerLine;
				Stretch.End = PixelTubesPerLine * (Part + 1) / LightsPerLine;
				Stretch.Length = Stretch.End - Stretch.First;
				Stretch.Middle = FVector(AcrossOf(Stretch.Line), Height, FirstZ + (Stretch.First + Stretch.End) / 2.0);

				for (int32 Tube = Stretch.First; Tube < Stretch.End; ++Tube)
				{
					Stretch.Tubes += HasTube(Stretch.Line, Tube) ? 1 : 0;
				}
			}

			return Lights;
		}();

		return Built;
	}

	FLinearColor CandelasOf(const FStretch& Stretch, const FShowFrame& Frame)
	{
		FLinearColor Sum = FLinearColor::Black;

		for (int32 Tube = Stretch.First; Tube < Stretch.End; ++Tube)
		{
			const FPixelTubeState& State = Frame.PixelTubes[PlaceIn(Stretch.Line, Tube)];

			if (State.Level > 0.0 && HasTube(Stretch.Line, Tube))
			{
				Sum += MeanOf(State, Tube, Frame.Show);
			}
		}

		return Sum * static_cast<float>(CandelasPerMetre);
	}
}

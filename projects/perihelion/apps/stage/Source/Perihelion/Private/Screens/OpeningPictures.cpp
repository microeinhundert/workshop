#include "Screens/OpeningPictures.h"

#include "Score/Eclipse.h"
#include "Score/Envelope.h"
#include "Score/Opening.h"
#include "Score/ScoreColors.h"
#include "Screens/WallNames.h"
#include "Svg/SvgDrawing.h"

namespace Perihelion::OpeningPictures
{
	namespace
	{
		/**
		 * The beats one letter takes to come up.
		 */
		constexpr double LetterBeats = 2.0;

		/**
		 * The most beats from the first letter to the last, whatever the name's length.
		 */
		constexpr double NameBeats = 5.0;

		/**
		 * The most beats from one letter to the next.
		 */
		constexpr double LetterStep = 0.5;

		/**
		 * How much the name has grown when the dark comes, with the ring round it.
		 */
		constexpr double NamePush = 0.03;

		/**
		 * The level of the name in the ring: a lamp's white that the camera's bloom leaves its hard edges.
		 */
		constexpr double NameLevel = 0.5;

		/**
		 * The beat of the show the name strikes on, black on the freed star: once the body has left it
		 * and the light in the air before the wall has thinned.
		 */
		constexpr double StrikeBeat = 2.0;

		/**
		 * The beat of the show the freed star begins to give way to the show's own picture on.
		 */
		constexpr double GivingBeat = 5.0;

		/**
		 * The colour of the name, sRGB: the white of a lamp.
		 */
		constexpr uint32 LampWhite = 0xfff0d8;

		/**
		 * The colours of the star's fire, sRGB, from its ember to its heart.
		 */
		constexpr uint32 Fire[] = {0xc23a06, 0xff8a1e, 0xffc66a, 0xfff1d6};

		/**
		 * Some of those colours, from one on.
		 */
		TArray<FLinearColor> FireFrom(const int32 First)
		{
			TArray<FLinearColor> Colors;

			for (int32 Place = First; Place < static_cast<int32>(UE_ARRAY_COUNT(Fire)); ++Place)
			{
				Colors.Add(ScoreColors::FromHex(Fire[Place]));
			}

			return Colors;
		}

		/**
		 * The radius of the ring round the name, which a long one has wider.
		 */
		double RingOf(const FScreenState& Screens)
		{
			return Screens.OpeningName ? WallNames::RingRound(*Screens.OpeningName) : Eclipse::RingRadius;
		}

		/**
		 * A layer with the star in its middle and the body where it stands before it, in a unit of so much.
		 */
		FScreenLayer RoundStar(FScreenLayer Layer, const Eclipse::FMoment& Moment, const double Unit)
		{
			Layer.Position = Eclipse::Star;
			Layer.Scale = Unit;
			Layer.First = Moment.Body.X / Unit;
			Layer.Second = Moment.Body.Y / Unit;
			Layer.Width = Moment.BodyRadius / Unit;

			return Layer;
		}

		/**
		 * The motes that the fall runs through.
		 */
		FScreenLayer Dust(const Eclipse::FMoment& Moment, const double Beat)
		{
			const double Shown = Envelope::Fade(Beat, Opening::FallBeat, Opening::FallBeat + 4.0) * (1.0 - Envelope::Fade(Beat, Opening::DiscBeat - 1.0, Opening::TotalityBeat - 2.0));

			return RoundStar({.Generator = EScreenGenerator::Dust, .Palette = {ScoreColors::FromHex(Opening::Gold)}, .Beats = 24.0, .Count = 26, .Detail = 5, .Seed = 3, .Density = 0.12, .Softness = 0.5, .Level = 0.3 * Shown}, Moment, 1.0);
		}

		/**
		 * The star. Its glare grows with the fall, and the freed one's blinds and dies down.
		 */
		FScreenLayer Star(const Eclipse::FMoment& Moment, const double Beat)
		{
			// Fire as high as the large star's would notch the outline of the small one.
			constexpr double FireRadius = 0.35;
			const double Since = Beat - Opening::Beats;
			const double Glare = Since < 0.0 ? Envelope::SoftFade(Beat, Opening::FallBeat - 1.0, Opening::DiscBeat - 4.0) : 1.0 + 7.0 * FMath::Exp(-1.6 * Since);

			return RoundStar({.Generator = EScreenGenerator::Star, .Palette = FireFrom(0), .Beats = 16.0, .Detail = 5, .Seed = 7, .Glow = Glare, .Distortion = 0.6 * FMath::Min(Moment.StarRadius / FireRadius, 1.0), .Level = Envelope::Fade(Beat, 0.0, 0.8)},
				Moment, Moment.StarRadius);
		}

		/**
		 * The corona, whose streamers breathe over the wings and the canopy.
		 */
		FScreenLayer Halo(const Eclipse::FMoment& Moment, const double Beat)
		{
			const double Breath = 0.85 + 0.12 * FMath::Sin(Envelope::TurnAt(Beat, 16.0));

			return RoundStar({.Generator = EScreenGenerator::Halo,
								 .Palette = {ScoreColors::FromHex(0xff3a1a), ScoreColors::FromHex(0xfff2e0), ScoreColors::FromHex(Opening::Ice)},
								 .Beats = 32.0,
								 .Seed = 5,
								 .Softness = 0.35,
								 .Glow = Envelope::Fade(Beat, Opening::TotalityBeat - 3.0, Opening::TotalityBeat + 1.0),
								 .Distortion = Breath * Envelope::SoftFade(Beat, Opening::TotalityBeat - 3.0, Opening::TotalityBeat + 5.0)},
				Moment, Moment.StarRadius);
		}

		/**
		 * The body, whose lit limb narrows to a hair as it moves away and then before the star.
		 */
		FScreenLayer Body(const Eclipse::FMoment& Moment, const double Beat)
		{
			const double Shown = Envelope::Fade(Beat, Opening::FallBeat, Opening::FallBeat + 2.0) * (1.0 - Envelope::Fade(Beat, Opening::DiscBeat + 1.0, Opening::TotalityBeat - 1.0));

			return {.Generator = EScreenGenerator::Body,
				.Palette = {ScoreColors::FromHex(0x4f8dff), ScoreColors::FromHex(0xffb064), ScoreColors::FromHex(0xfff0d8)},
				.Beats = 0.0,
				.Count = 5,
				.Detail = 3,
				.Seed = 9,
				.Softness = 0.2,
				.Glow = 1.0,
				.Distortion = 1.2,
				.First = FMath::Lerp(0.26, 0.05, Envelope::SoftFade(Beat, 12.0, 22.0)),
				.Position = Eclipse::Star + Moment.Body,
				.Scale = Moment.BodyRadius,
				.Rotation = FMath::RadiansToDegrees(FMath::Atan2(-Moment.Body.Y, -Moment.Body.X)),
				.Level = Shown};
		}

		/**
		 * The front of the hit.
		 */
		FScreenLayer Front(const Eclipse::FMoment& Moment, const double Beat)
		{
			return RoundStar({.Generator = EScreenGenerator::Front, .Palette = FireFrom(1), .Beats = 4.0, .Seed = 3, .Density = Moment.Front, .Softness = 0.4, .Level = 1.0 - Envelope::Fade(Beat, Opening::Beats + 1.0, Opening::Beats + 2.5)}, Moment, 1.0);
		}

		/**
		 * The name's surfaces or its edges at a level, before the star's middle.
		 */
		FScreenLayer Name(const FScreenState& Screens, const FLinearColor& Color, const double Level, FScreenDrawingLook Look)
		{
			return {.Generator = EScreenGenerator::Drawing, .Palette = {Color}, .Beats = 0.0, .Glow = 0.0, .Position = Eclipse::Star, .Drawing = Screens.OpeningName, .DrawingLook = MoveTemp(Look), .Blend = EScreenBlend::Normal, .Level = Level};
		}

		/**
		 * The name as it comes up in the ring, its edges or its surfaces, each letter as far as it has come.
		 */
		FScreenLayer RisingName(const FScreenState& Screens, const double Beat, const bool bIsEdges)
		{
			const int32 LetterCount = Screens.OpeningName->Names.Num();
			FScreenDrawingLook Look{.Paint = EScreenDrawingPaint::Palette, .Outline = bIsEdges ? 1.5 : 0.0, .Fill = bIsEdges ? 0.0 : 1.0};

			for (int32 Letter = 0; Letter < LetterCount; ++Letter)
			{
				const double Risen = LetterAt(Beat, Letter, LetterCount);
				// A light runs round the letter first, and it fills as the light comes back to where it began.
				Look.Elements.Add({.Id = Screens.OpeningName->Names[Letter].Id, .Level = bIsEdges ? FMath::Min(4.0 * Risen, 1.0) : Envelope::Fade(Risen, 0.4, 1.0), .Draw = bIsEdges ? FMath::Min(1.5 * Risen, 1.0) : 1.0});
			}

			FScreenLayer Rising = Name(Screens, ScoreColors::FromHex(LampWhite), NameLevel, MoveTemp(Look));
			Rising.Scale = 1.0 + NamePush * Envelope::SoftFade(Beat, Opening::NameBeat + 4.0, Opening::BlackBeat);
			Rising.Blend = bIsEdges ? EScreenBlend::Max : EScreenBlend::Normal;

			return Rising;
		}
	}

	TArray<FScreenLayer> LayersAt(const FScreenState& Screens, const double Beat)
	{
		if (Beat >= Opening::BlackBeat && Beat < Opening::Beats)
		{
			return {};
		}

		const Eclipse::FMoment Moment = Eclipse::At(Beat, RingOf(Screens));

		if (Beat >= Opening::Beats)
		{
			return {Star(Moment, Beat), Front(Moment, Beat)};
		}

		TArray<FScreenLayer> Layers = {Dust(Moment, Beat), Star(Moment, Beat), Halo(Moment, Beat), Body(Moment, Beat)};
		Layers.RemoveAll([](const FScreenLayer& Layer) {
			return Layer.Level <= 0.0;
		});

		return Layers;
	}

	TArray<FScreenLayer> WallAt(const FScreenState& Screens, const double Beat)
	{
		TArray<FScreenLayer> Layers = LayersAt(Screens, Beat);

		if (!Screens.OpeningName)
		{
			return Layers;
		}

		if (Beat > Opening::NameBeat && Beat < Opening::BlackBeat)
		{
			Layers.Add(RisingName(Screens, Beat, false));
			Layers.Add(RisingName(Screens, Beat, true));
		}
		else if (Beat >= Opening::Beats + StrikeBeat)
		{
			// It is gone before the show's own picture comes in, which would cut its letters.
			const double Left = 1.0 - Envelope::Fade(Beat, Opening::Beats + GivingBeat - 1.0, Opening::Beats + GivingBeat + 0.5);
			Layers.Add(Name(Screens, FLinearColor::Black, Left, {.Paint = EScreenDrawingPaint::Palette, .Fill = 1.0}));
		}

		return Layers;
	}

	double LitTo(const FScreenState& Screens, const double Beat)
	{
		return Eclipse::At(Beat, RingOf(Screens)).Front;
	}

	double RemainingAt(const double Beat)
	{
		return 1.0 - Envelope::SoftFade(Beat, Opening::Beats + GivingBeat, Opening::Beats + Opening::RingBeats);
	}

	double LetterAt(const double Beat, const int32 Letter, const int32 LetterCount)
	{
		const double Step = FMath::Min(LetterStep, NameBeats / FMath::Max(LetterCount - 1, 1));
		const double Start = Opening::NameBeat + Step * Letter;

		return Envelope::Fade(Beat, Start, Start + LetterBeats);
	}
}

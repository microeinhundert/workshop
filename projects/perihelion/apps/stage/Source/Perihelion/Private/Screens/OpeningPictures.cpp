#include "Screens/OpeningPictures.h"

#include "Score/Eclipse.h"
#include "Score/Envelope.h"
#include "Score/Opening.h"
#include "Score/OpeningCrossing.h"
#include "Score/OpeningHeart.h"
#include "Score/OpeningPanels.h"
#include "Score/ScoreColors.h"
#include "Screens/ScreenPanels.h"
#include "Screens/WallNames.h"
#include "Svg/SvgDrawing.h"

namespace Perihelion::OpeningPictures
{
	namespace
	{
		/**
		 * The level of the name before the ring: a white that the camera's bloom leaves its hard edges.
		 */
		constexpr double NameLevel = 0.2;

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
		 * The white of the name, linear.
		 */
		const FLinearColor NameWhite(1.0f, 0.96f, 0.91f);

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
		 * The freed star, whose glare blinds and dies down.
		 */
		FScreenLayer Star(const Eclipse::FMoment& Moment, const double Beat)
		{
			// Fire as high as the large star's would notch the outline of the small one.
			constexpr double FireRadius = 0.35;

			return RoundStar({.Generator = EScreenGenerator::Star,
								 .Palette = FireFrom(0),
								 .Beats = 16.0,
								 .Detail = 5,
								 .Seed = 7,
								 .Density = 1.0,
								 .Glow = 1.0 + 7.0 * FMath::Exp(-1.6 * (Beat - Opening::Beats)),
								 .Distortion = 0.6 * FMath::Min(Moment.StarRadius / FireRadius, 1.0)},
				Moment, Moment.StarRadius);
		}

		/**
		 * The front of the hit.
		 */
		FScreenLayer Front(const Eclipse::FMoment& Moment, const double Beat)
		{
			return RoundStar({.Generator = EScreenGenerator::Front, .Palette = FireFrom(1), .Beats = 4.0, .Seed = 3, .Density = Moment.Front, .Softness = 0.4, .Level = 1.0 - Envelope::Fade(Beat, Opening::Beats + 1.0, Opening::Beats + 2.5)}, Moment, 1.0);
		}

		/**
		 * The name about a place at a level.
		 */
		FScreenLayer Name(const FScreenState& Screens, const FVector2D& Place, const FLinearColor& Color, const double Level, FScreenDrawingLook Look)
		{
			return {.Generator = EScreenGenerator::Drawing, .Palette = {Color}, .Beats = 0.0, .Glow = 0.0, .Position = Place, .Drawing = Screens.OpeningName->Drawing, .DrawingLook = MoveTemp(Look), .Blend = EScreenBlend::Normal, .Level = Level};
		}

		/**
		 * How many beats a second has: a layer whose cycle is this long counts its time in seconds.
		 */
		constexpr double BeatsASecond = Score::Tempo / 60.0;

		/**
		 * The colours of the opening's fire, linear: the ember, the hot of a vein and the pale of its core.
		 */
		const TArray<FLinearColor> Embers = {Opening::Ember, FLinearColor(1.0f, 0.62f, 0.32f), FLinearColor(1.0f, 0.8f, 0.62f)};

		/**
		 * How much a stroke of the heart at full strength whitens the hottest of the star's skin.
		 */
		constexpr double StrokeWhitens = 0.3;

		/**
		 * How much it widens the skin's veins, a share of their width at rest.
		 */
		constexpr double StrokeSwells = 0.12;

		/**
		 * How far it carries the skin's flow on, seconds of its drift.
		 */
		constexpr double StrokeCarries = 0.9;

		/**
		 * The level of the skin between two pairs of strokes.
		 */
		constexpr double RestLevel = 0.35;

		/**
		 * How much a pair's swell at full strength adds to that level.
		 */
		constexpr double StrokeLights = 0.5;

		/**
		 * How much hotter a screen burns as it cuts to the skin, which is gone a beat after.
		 */
		constexpr double CutWhitens = 1.5;

		/**
		 * The level of the booth's screen, which stands before the performer.
		 */
		constexpr double BoothLevel = 0.55;

		/**
		 * The level of the rails and the flown battens, which hang nearest the audience's eyes.
		 */
		constexpr double StripLevel = 0.8;

		/**
		 * The star's skin as a screen of a rank shows it at a beat, at rest: what the heart does to it,
		 * and nothing of its place. The heart reaches a rank later than the one before it.
		 */
		FScreenLayer SkinOf(const double Rank, const double Beat)
		{
			const double Felt = Beat - Opening::PanelDelays::HeartOnSkinBeats * Rank;
			const double Cut = Opening::SkinBeat + Opening::PanelDelays::SkinCutBeats * Rank;

			return {.Generator = EScreenGenerator::Skin,
				.Palette = Embers,
				.Beats = BeatsASecond,
				.Detail = 5,
				.Width = StrokeCarries * (Opening::CarriedAt(Felt) - Opening::CarriedAt(Opening::SkinBeat)),
				.Softness = StrokeSwells * Opening::HeartAt(Felt),
				.Glow = 1.0 + StrokeWhitens * Opening::HeartAt(Felt) + CutWhitens * FMath::Exp(-3.0 * (Beat - Cut)),
				.Distortion = 1.0,
				.Level = RestLevel + StrokeLights * Opening::SwellAt(Felt)};
		}

		/**
		 * The skin on the LED wall and the booth: a plain that runs away to a horizon over
		 * the wall's upper edge and turns slowly, in the unit the shot was drawn in.
		 */
		FPicture SkinPlain(const double Beat, const int32 Panel, const double Level)
		{
			const double Seconds = (Beat - Opening::SkinBeat) / BeatsASecond;
			FScreenLayer Layer = SkinOf(0.0, Beat);
			Layer.Count = 3;
			Layer.Seed = 7;
			Layer.Density = 1.0;
			Layer.Second = 0.16;
			Layer.Scale = Opening::ShotUnit;
			Layer.Rotation = FMath::RadiansToDegrees(0.018 * Seconds - 0.1);
			Layer.Level *= Level;

			return {.Layers = {Layer}, .Panels = {Panel}};
		}

		/**
		 * The skin on the panels of a rank beside the wall: nearer still, each
		 * a part of its own, running down a wing and along a strip at its own pace.
		 */
		FPicture SkinClose(const double Rank, const int32 Place, const bool bIsWing, const double Beat)
		{
			// Every second rank runs the other way.
			const double Pace = (Place % 2 == 0 ? 0.5 : -0.5) * (0.1 + 0.035 * Rank);
			FScreenLayer Layer = SkinOf(Rank, Beat);
			Layer.Count = 2;
			Layer.Seed = 40 + 3 * Place;
			Layer.Density = 0.0;
			(bIsWing ? Layer.Second : Layer.First) = Pace;
			Layer.Scale = bIsWing ? 1.2 : 9.8;
			Layer.Stretch = bIsWing ? 0.575 : 0.486;
			Layer.Level *= bIsWing ? 1.0 : StripLevel;

			return {.Layers = {Layer}, .bIsFramedByPanel = true, .Apart = 37.0};
		}

		/**
		 * How bright the line through a rail's or a flown batten's middle is at a full stroke of the heart.
		 */
		constexpr double BladeLevel = 0.2;

		/**
		 * The star's edge as the panels of a rank show it at a beat: one picture across the
		 * whole hall, each panel the part where it hangs, lifted by the heart a rank later
		 * than the one before it. It comes out of the black within the first half beat.
		 */
		FScreenLayer EdgeOf(const double Rank, const double Beat)
		{
			const double Come = Beat / Opening::SkinBeat;

			return {.Generator = EScreenGenerator::Edge,
				.Palette = Embers,
				.Beats = BeatsASecond,
				.Seed = 3,
				.Density = Come,
				.Glow = 0.05 + 0.9 * Opening::HeartAt(Beat - Opening::PanelDelays::HeartOnEdgeBeats * Rank) + 0.55 * Come * Come,
				.Scale = Opening::ShotUnit,
				.Level = FMath::SmoothStep(-0.3, 0.3, Beat)};
		}

		/**
		 * The line through the middle of a rail or a flown batten, which the heart lights from beat 3 on, fully by
		 * beat 8: all but dark between two strokes, and dimmer the further out the strip hangs.
		 */
		FScreenLayer BladeOf(const double Rank, const double Beat)
		{
			const double Heart = Opening::HeartAt(Beat - Opening::PanelDelays::HeartOnEdgeBeats * Rank);

			return {.Generator = EScreenGenerator::Blade, .Palette = Embers, .Width = 0.07, .First = 0.0, .Second = 1.0, .Level = BladeLevel * (0.05 + 0.95 * Heart) * FMath::SmoothStep(3.0, 8.0, Beat) * FMath::Exp(-0.5 * (Rank - 1.15))};
		}

		/**
		 * The star's edge: across the LED wall, the booth and the wings as one picture, the panels of a
		 * rank in a use of their own, and on every rail and flown batten the line through its middle
		 * alone, since a strip hangs over the hall and has no place in the picture plane before the stage.
		 */
		TArray<FPicture> Edge(const double Beat)
		{
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TArray<FPicture> Pictures;
			TArray<double> Ranks;

			for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
			{
				const double Rank = Opening::RankOf(Panels[Panel]);
				int32 Place = Ranks.IndexOfByKey(Rank);

				if (Place == INDEX_NONE)
				{
					const EPerihelionScreenSurfaces Group = Panels[Panel].Group;
					const bool bIsStrip = Group == EPerihelionScreenSurfaces::Rails || Group == EPerihelionScreenSurfaces::Battens;
					Place = Ranks.Add(Rank);
					Pictures.Add({.Layers = {bIsStrip ? BladeOf(Rank, Beat) : EdgeOf(Rank, Beat)}});
				}

				Pictures[Place].Panels.Add(Panel);
			}

			return Pictures;
		}

		/**
		 * The cut to the star's skin: the wall and the booth at once, and every other screen
		 * half a beat after the rank before it, from the middle outward.
		 */
		TArray<FPicture> Skin(const double Beat)
		{
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TArray<FPicture> Pictures;
			TArray<double> Ranks;

			for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
			{
				const EPerihelionScreenSurfaces Group = Panels[Panel].Group;
				const double Rank = Opening::RankOf(Panels[Panel]);

				if (Rank == 0.0)
				{
					Pictures.Add(SkinPlain(Beat, Panel, Group == EPerihelionScreenSurfaces::Booth ? BoothLevel : 1.0));
					Ranks.Add(Rank);
				}
				else if (Beat >= Opening::SkinBeat + Opening::PanelDelays::SkinCutBeats * Rank)
				{
					const bool bIsWing = Group == EPerihelionScreenSurfaces::Wings;
					// The wings' ranks are whole numbers and the strips' are not, so no wing shares one with a strip.
					int32 Place = Ranks.IndexOfByKey(Rank);

					if (Place == INDEX_NONE)
					{
						Place = Ranks.Add(Rank);
						Pictures.Add(SkinClose(Rank, Place, bIsWing, Beat));
					}

					Pictures[Place].Panels.Add(Panel);
				}
			}

			return Pictures;
		}

		/**
		 * How bright the line of light in a right wing is as the wing has narrowed to it.
		 */
		constexpr double NarrowedLevel = 0.22;

		/**
		 * The level of the haze on the rails and the flown battens, which hang nearer the audience than the sun's.
		 */
		constexpr double HazeLevel = 0.4;

		/**
		 * The sun in its haze at a beat of the crossing, with the Earth where it stands before it:
		 * one picture on the plane before the stage, which drifts and draws nearer all along.
		 */
		FScreenLayer SunOf(const double Beat)
		{
			const double Seconds = Beat / BeatsASecond;
			const double Nearer = Opening::ShotUnit * (1.0 + 0.1 * (Beat - Opening::CrossingBeat) / 12.0);
			const FVector2D Drift(0.012 * FMath::Sin(0.5 * Seconds), 0.008 * FMath::Sin(0.37 * Seconds));
			const Opening::FEarth Earth = Opening::EarthAt(Beat);

			return {.Generator = EScreenGenerator::Sun,
				.Palette = Embers,
				.Beats = BeatsASecond,
				.Seed = 11,
				.Density = 1.0,
				.Width = Earth.Radius,
				.Softness = 0.0,
				.Glow = 1.0 + 0.12 * Opening::HeartAt(Beat),
				.Distortion = 1.0 - FMath::SmoothStep(Opening::CoveredBeat - 0.8, Opening::CoveredBeat, Beat),
				.First = Earth.Centre.X,
				.Second = Earth.Centre.Y,
				.Position = Nearer * (Opening::SunPlace - Drift),
				.Scale = Nearer};
		}

		/**
		 * The crossing: the sun on the LED wall, the booth and the wings as one picture. A rail or a flown batten
		 * hangs before it and has its haze alone, which the Earth darkens without an edge. The right wings,
		 * which the Earth never reaches, narrow to a line of light each, the outermost last, and go out.
		 */
		TArray<FPicture> Crossing(const double Beat)
		{
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			const FScreenLayer Sun = SunOf(Beat);
			FScreenLayer BoothSun = Sun;
			BoothSun.Level = BoothLevel;
			FScreenLayer Haze = Sun;
			Haze.Density = 0.0;
			Haze.Level = HazeLevel;
			Haze.Softness = 0.4;
			Haze.Distortion = 0.0;
			TArray<FPicture> Pictures = {{.Layers = {Sun}}, {.Layers = {BoothSun}}, {.Layers = {Haze}}};

			for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
			{
				switch (Panels[Panel].Group)
				{
					case EPerihelionScreenSurfaces::Booth:
						Pictures[1].Panels.Add(Panel);
						break;
					case EPerihelionScreenSurfaces::Rails:
					case EPerihelionScreenSurfaces::Battens:
						Pictures[2].Panels.Add(Panel);
						break;
					case EPerihelionScreenSurfaces::Wings:
					{
						if (Panels[Panel].Across < 0.0)
						{
							Pictures[0].Panels.Add(Panel);
							break;
						}

						const double Rank = Opening::RankOf(Panels[Panel]);
						const double Narrowed = FMath::SmoothStep(23.0 + 0.3 * Rank, 29.6 - 0.27 * (5.0 - Rank), Beat);
						const double Out = FMath::SmoothStep(28.2, 30.0 - 0.12 * Rank, Beat);
						FScreenLayer Giving = Sun;
						Giving.Level = 1.0 - Narrowed;
						Pictures.Add({.Layers = {Giving, {.Generator = EScreenGenerator::Blade, .Palette = Embers, .Width = FMath::Lerp(0.9, 0.05, Narrowed), .First = 1.0, .Second = 0.0, .Level = NarrowedLevel * Narrowed * (1.0 - Out)}}, .Panels = {Panel}});
						break;
					}
					default:
						Pictures[0].Panels.Add(Panel);
						break;
				}
			}

			return Pictures;
		}

		/**
		 * The level of the ring's light on the booth's screen: a hint of it, as the performer stands before the black.
		 */
		constexpr double RingBoothLevel = 0.15;

		/**
		 * How wild the fire has become under the name at a beat, 0 to 1: it
		 * breaks out of the ring and climbs in the blades until all is dark.
		 */
		double WildAt(const double Beat)
		{
			return FMath::SmoothStep(43.5, Opening::BlackBeat, Beat);
		}

		/**
		 * The ring on the plane before the stage at a beat: it comes out of the covered sun's black within
		 * a beat and a half, draws nearer all along, dims for the name and grows wild behind it.
		 */
		FScreenLayer RingAt(const double Beat)
		{
			const double Seconds = (Beat - Opening::CoveredBeat) / BeatsASecond;
			const double Nearer = Opening::ShotUnit * (1.0 + 0.1 * FMath::SmoothStep(32.0, 55.0, Beat) + 0.004 * Seconds);

			return {.Generator = EScreenGenerator::Threads,
				.Palette = Embers,
				.Beats = BeatsASecond,
				.Seed = 21,
				.Density = FMath::SmoothStep(29.6, 34.0, Beat),
				.Glow = (1.0 + 0.3 * Opening::HeartAt(Beat)) * (1.0 - 0.35 * FMath::SmoothStep(39.6, 41.0, Beat) * (1.0 - WildAt(Beat))),
				.Distortion = WildAt(Beat),
				.Scale = Nearer,
				.Level = FMath::SmoothStep(Opening::CoveredBeat, Opening::CoveredBeat + 1.3, Beat)};
		}

		/**
		 * The ring: on the LED wall and the booth alone, which it fits, and every other screen is black.
		 */
		TArray<FPicture> Ring(const double Beat)
		{
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			const FScreenLayer OnWall = RingAt(Beat);
			FScreenLayer OnBooth = OnWall;
			OnBooth.Level *= FMath::Lerp(RingBoothLevel, BoothLevel, WildAt(Beat));
			TArray<FPicture> Pictures = {{.Layers = {OnWall}}, {.Layers = {OnBooth}}};

			for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
			{
				if (Opening::RankOf(Panels[Panel]) == 0.0)
				{
					Pictures[Panels[Panel].Group == EPerihelionScreenSurfaces::Booth ? 1 : 0].Panels.Add(Panel);
				}
			}

			return Pictures;
		}

		/**
		 * How much the name grows in the end, as though it came nearer.
		 */
		constexpr double NameGrows = 0.045;

		/**
		 * The name before the ring: whole from its first light, it strikes a little brighter than
		 * it stands, is there within half a second and grows slowly from then on.
		 */
		FScreenLayer StrikingName(const FScreenState& Screens, const double Beat)
		{
			const double Since = (Beat - Opening::NameBeat) / BeatsASecond;
			const double Come = 1.0 - FMath::Exp(-9.0 * Since);
			FScreenLayer Struck = Name(Screens, FVector2D::ZeroVector, NameWhite, NameLevel * Come * (1.0 + FMath::Exp(-4.0 * Since)), {.Paint = EScreenDrawingPaint::Palette, .Outline = 0.0, .Fill = 1.0});
			Struck.Scale = 1.0 + NameGrows * (1.0 - FMath::Exp(-0.22 * Since));

			return Struck;
		}

		/**
		 * How bright the fire is on the rails and the flown battens beside that on the wings.
		 */
		constexpr double FireStripLevel = 0.75;

		/**
		 * The blade that the name strikes down the middle of each panel of a rank, a moment later
		 * than on the rank before it, and the fire that climbs in it with every stroke of the heart.
		 */
		FScreenLayer BlazeOf(const double Rank, const bool bIsWing, const double Beat)
		{
			const double Since = Beat - Opening::NameBeat - Opening::PanelDelays::BladeBeats * Rank;
			const double Struck = Since > 0.0 ? FMath::Exp(-1.1 * Since) : 0.0;
			const double Heart = Opening::HeartAt(Beat - Opening::PanelDelays::HeartInFireBeats * Rank);
			const double Wild = WildAt(Beat);
			const double Level = bIsWing ? 1.0 : FireStripLevel;

			return {.Generator = EScreenGenerator::Blaze,
				.Palette = Embers,
				.Beats = BeatsASecond,
				.Seed = 60 + FMath::RoundToInt32(20.0 * Rank),
				.Density = Wild,
				.Width = 0.035 + 0.1 * Struck + 0.05 * Heart + 0.55 * Wild * Wild,
				.Softness = 4.0 * Struck,
				.Glow = 0.1 + 5.0 * Struck + 1.5 * Heart + 0.5 * Wild,
				.Distortion = 0.5 + 1.1 * Heart,
				.First = bIsWing ? 1.0 : 0.0,
				.Second = bIsWing ? 0.0 : 1.0,
				.Level = Since > 0.0 ? Level : 0.0};
		}

		/**
		 * The name: on the LED wall before the ring, whose fire darkens behind its letters, with a blade on every
		 * screen beside it, the panels of a rank in a use of their own and each with a part of the fire of its own.
		 */
		TArray<FPicture> Naming(const FScreenState& Screens, const double Beat)
		{
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TArray<FPicture> Pictures = Ring(Beat);

			if (Screens.OpeningName)
			{
				const FScreenLayer Struck = StrikingName(Screens, Beat);
				FScreenLayer& Behind = Pictures[0].Layers[0];
				const FVector2D Half = Struck.Scale / Behind.Scale * Screens.OpeningName->Half;
				Behind.First = Half.X;
				Behind.Second = Half.Y;
				Behind.Softness = 0.72 * FMath::SmoothStep(0.0, 0.6 * BeatsASecond, Beat - Opening::NameBeat);
				Pictures[0].Layers.Add(Struck);
			}

			TMap<double, int32> Places;

			for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
			{
				const double Rank = Opening::RankOf(Panels[Panel]);

				if (Rank == 0.0)
				{
					continue;
				}

				const int32* const Place = Places.Find(Rank);
				const int32 Own = Place ? *Place : Places.Add(Rank, Pictures.Add({.Layers = {BlazeOf(Rank, Panels[Panel].Group == EPerihelionScreenSurfaces::Wings, Beat)}, .Apart = 37.0}));
				Pictures[Own].Panels.Add(Panel);
			}

			return Pictures;
		}

		/**
		 * The freed star of the hit and of the show it rings on in, on every screen, and black before it on the LED
		 * wall the name, which is gone before the show's own picture comes in, as that would cut its letters.
		 */
		TArray<FPicture> Freed(const FScreenState& Screens, const double Beat)
		{
			const Eclipse::FMoment Moment = Eclipse::At(Beat, Eclipse::RingRadius);
			const TArray<FScreenLayer> Layers = {Star(Moment, Beat), Front(Moment, Beat)};
			// The LED wall is the first of the panels.
			TArray<FPicture> Pictures = {{.Layers = Layers, .Panels = {0}, .bIsFromFloor = true}, {.Layers = Layers, .bIsFromFloor = true}};

			for (int32 Panel = 1; Panel < ScreenPanels::Count; ++Panel)
			{
				Pictures[1].Panels.Add(Panel);
			}

			if (Screens.OpeningName && Beat >= Opening::Beats + StrikeBeat)
			{
				const double Left = 1.0 - Envelope::Fade(Beat, Opening::Beats + GivingBeat - 1.0, Opening::Beats + GivingBeat + 0.5);
				Pictures[0].Layers.Add(Name(Screens, Eclipse::Star, FLinearColor::Black, Left, {.Paint = EScreenDrawingPaint::Palette, .Fill = 1.0}));
			}

			return Pictures;
		}
	}

	TArray<FPicture> PicturesAt(const FScreenState& Screens, const double Beat)
	{
		if (Beat < Opening::SkinBeat)
		{
			return Edge(Beat);
		}

		if (Beat < Opening::CrossingBeat)
		{
			return Skin(Beat);
		}

		if (Beat < Opening::CoveredBeat)
		{
			return Crossing(Beat);
		}

		if (Beat < Opening::NameBeat)
		{
			return Ring(Beat);
		}

		if (Beat < Opening::BlackBeat)
		{
			return Naming(Screens, Beat);
		}

		return Beat < Opening::Beats ? TArray<FPicture>() : Freed(Screens, Beat);
	}

	double LitTo(const double Beat)
	{
		return Eclipse::At(Beat, Eclipse::RingRadius).Front;
	}

	double RemainingAt(const double Beat)
	{
		return 1.0 - Envelope::SoftFade(Beat, Opening::Beats + GivingBeat, Opening::Beats + Opening::RingBeats);
	}
}

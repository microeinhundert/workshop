#include "Screens/OpeningPictures.h"

#include "Score/Envelope.h"
#include "Score/Opening.h"
#include "Score/OpeningCrossing.h"
#include "Score/OpeningGlitch.h"
#include "Score/OpeningHeart.h"
#include "Score/OpeningIgnition.h"
#include "Score/OpeningPanels.h"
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
		 * The beat of the show the fire of the hit begins to give way to the show's own picture on.
		 */
		constexpr double GivingBeat = 5.0;

		/**
		 * The white of the name, linear.
		 */
		const FLinearColor NameWhite(1.0f, 0.96f, 0.91f);

		/**
		 * The name about a place at a level.
		 */
		FScreenLayer Name(const FScreenState& Screens, const FVector2D& Place, const FLinearColor& Color, const double Level, FScreenDrawingLook Look)
		{
			return {.Generator = EScreenGenerator::Drawing,
				.Palette = {Color},
				.Cycle = {.Beats = 0.0},
				.Glow = 0.0,
				.Place = {.Position = Place},
				.Drawing = Screens.OpeningName->Drawing,
				.DrawingLook = MoveTemp(Look),
				.Blend = EScreenBlend::Normal,
				.Level = Level};
		}

		/**
		 * How many beats a second has: a layer whose cycle is this long counts its time in seconds.
		 */
		constexpr double BeatsASecond = Opening::Tempo / 60.0;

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
		 * How much hotter a screen burns as the skin catches on it, which is gone a beat after.
		 */
		constexpr double CatchingWhitens = 1.5;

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
			const double Turn = Opening::SkinBeat + Opening::PanelDelays::SkinCutBeats * Rank;

			return {.Generator = EScreenGenerator::Skin,
				.Palette = Embers,
				.Cycle = {.Beats = BeatsASecond},
				.Detail = 5,
				.Width = StrokeCarries * (Opening::CarriedAt(Felt) - Opening::CarriedAt(Opening::SkinBeat)),
				.Softness = StrokeSwells * Opening::HeartAt(Felt),
				.Glow = 1.0 + StrokeWhitens * Opening::HeartAt(Felt) + CatchingWhitens * FMath::Exp(-3.0 * (Beat - Turn)),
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
			Layer.Place = {.Scale = Opening::ShotUnit, .Rotation = FMath::RadiansToDegrees(0.018 * Seconds - 0.1)};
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
			Layer.Place = {.Scale = bIsWing ? 1.2 : 9.8, .Stretch = bIsWing ? 0.575 : 0.486};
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
			// It has come as far as it does by the skin's first beat, and stands so while the skin catches on it.
			const double Come = FMath::Min(Beat / Opening::SkinBeat, 1.0);

			return {.Generator = EScreenGenerator::Edge,
				.Palette = Embers,
				.Cycle = {.Beats = BeatsASecond},
				.Seed = 3,
				.Density = Come,
				.Glow = 0.05 + 0.9 * Opening::HeartAt(Beat - Opening::PanelDelays::HeartOnEdgeBeats * Rank) + 0.55 * Come * Come,
				.Place = {.Scale = Opening::ShotUnit},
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
		 * It dies away on a screen beside the LED wall once that catches, and is burnt on the wall by the end.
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
					FScreenLayer Layer = bIsStrip ? BladeOf(Rank, Beat) : EdgeOf(Rank, Beat);
					Layer.Level *= Rank == 0.0 ? 1.0 : Opening::EdgeLeftAt(Rank, Beat);
					Pictures.Add({.Layers = {Layer}});
				}

				if (Rank == 0.0 ? Beat < Opening::IgnitedBeat : Opening::EdgeLeftAt(Rank, Beat) > 0.0)
				{
					Pictures[Place].Panels.Add(Panel);
				}
			}

			Pictures.RemoveAll([](const FPicture& Picture) {
				return Picture.Panels.IsEmpty();
			});

			return Pictures;
		}

		/**
		 * The star's skin: it spreads over the wall and the booth from the edge on them, moving
		 * slowly at first, and every other screen catches half a beat after the rank before it.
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
					const double Moved = Opening::SkinBeatAt(Beat);
					FPicture Plain = SkinPlain(Moved, Panel, Group == EPerihelionScreenSurfaces::Booth ? BoothLevel : 1.0);
					Plain.Beat = Moved;

					if (Beat < Opening::IgnitedBeat)
					{
						Plain.Crossing = ScreenText::StageCrossingIgnites;
						Plain.Crossed = Opening::SpreadAt(Beat);
					}

					Pictures.Add(MoveTemp(Plain));
					Ranks.Add(Rank);
					continue;
				}

				// The wings' ranks are whole numbers and the strips' are not, so no wing shares one with a strip.
				int32 Place = Ranks.IndexOfByKey(Rank);

				// A rank has its place before it catches, since its part of the skin follows from it.
				if (Place == INDEX_NONE)
				{
					Place = Ranks.Add(Rank);
					FPicture Close = SkinClose(Rank, Place, Group == EPerihelionScreenSurfaces::Wings, Beat);
					Close.Crossing = ScreenText::StageCrossingKindles;
					Close.Crossed = Opening::KindledAt(Rank, Beat);
					Pictures.Add(MoveTemp(Close));
				}

				if (Pictures[Place].Crossed > 0.0)
				{
					Pictures[Place].Panels.Add(Panel);
				}
			}

			Pictures.RemoveAll([](const FPicture& Picture) {
				return Picture.Panels.IsEmpty();
			});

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
				.Cycle = {.Beats = BeatsASecond},
				.Seed = 11,
				.Density = 1.0,
				.Width = Earth.Radius,
				.Softness = 0.0,
				.Glow = 1.0 + 0.12 * Opening::HeartAt(Beat),
				.Distortion = 1.0 - FMath::SmoothStep(Opening::CoveredBeat - 0.8, Opening::CoveredBeat, Beat),
				.First = Earth.Centre.X,
				.Second = Earth.Centre.Y,
				.Place = {.Position = Nearer * (Opening::SunPlace - Drift), .Scale = Nearer}};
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
				.Cycle = {.Beats = BeatsASecond},
				.Seed = 21,
				.Density = FMath::SmoothStep(29.6, 34.0, Beat),
				.Glow = (1.0 + 0.3 * Opening::HeartAt(Beat)) * (1.0 - 0.35 * FMath::SmoothStep(39.6, 41.0, Beat) * (1.0 - WildAt(Beat))),
				.Distortion = WildAt(Beat),
				.Place = {.Scale = Nearer},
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
			Struck.Place.Scale = 1.0 + NameGrows * (1.0 - FMath::Exp(-0.22 * Since));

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
				.Cycle = {.Beats = BeatsASecond},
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
		 * Adds a picture for each rank of the screens beside the LED wall and the booth,
		 * its panels so many seconds apart, of the layer that is drawn for a rank and a wing.
		 */
		void AddByRank(TArray<FPicture>& Pictures, const double Apart, const TFunctionRef<FScreenLayer(double Rank, bool bIsWing)>& LayerOf)
		{
			const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
			TMap<double, int32> Places;

			for (int32 Panel = 0; Panel < Panels.Num(); ++Panel)
			{
				const double Rank = Opening::RankOf(Panels[Panel]);

				if (Rank == 0.0)
				{
					continue;
				}

				const int32* const Place = Places.Find(Rank);
				const int32 Own = Place ? *Place : Places.Add(Rank, Pictures.Add({.Layers = {LayerOf(Rank, Panels[Panel].Group == EPerihelionScreenSurfaces::Wings)}, .Apart = Apart}));
				Pictures[Own].Panels.Add(Panel);
			}
		}

		/**
		 * The name: on the LED wall before the ring, whose fire darkens behind its letters, with a blade on every
		 * screen beside it, the panels of a rank in a use of their own and each with a part of the fire of its own.
		 */
		TArray<FPicture> Naming(const FScreenState& Screens, const double Beat)
		{
			TArray<FPicture> Pictures = Ring(Beat);

			if (Screens.OpeningName)
			{
				const FScreenLayer Struck = StrikingName(Screens, Beat);
				FScreenLayer& Behind = Pictures[0].Layers[0];
				const FVector2D Half = Struck.Place.Scale / Behind.Place.Scale * Screens.OpeningName->Half;
				Behind.First = Half.X;
				Behind.Second = Half.Y;
				Behind.Softness = 0.72 * FMath::SmoothStep(0.0, 0.6 * BeatsASecond, Beat - Opening::NameBeat);
				Pictures[0].Layers.Add(Struck);
			}

			AddByRank(Pictures, 37.0, [Beat](const double Rank, const bool bIsWing) {
				return BlazeOf(Rank, bIsWing, Beat);
			});

			return Pictures;
		}

		/**
		 * How much brighter the hit strikes on a screen beside the LED wall than on the wall itself.
		 */
		constexpr double HitBeside = 1.2;

		/**
		 * The hit on the screens of a rank: dark until its front is there, and then the one picture they share.
		 */
		FScreenLayer BlastOf(const double Rank, const double Beat)
		{
			const double Since = Beat - Opening::Beats;
			const double Here = Since - Opening::PanelDelays::HitBeats * Rank;

			return {.Generator = EScreenGenerator::Blast,
				.Palette = Embers,
				.Cycle = {.Beats = BeatsASecond},
				.Seed = 83,
				.Density = Since,
				.Glow = Rank > 0.0 ? 1.0 + HitBeside * FMath::Exp(-3.0 * FMath::Max(Here, 0.0)) : 1.0,
				.Place = {.Scale = Opening::ShotUnit},
				.Level = FMath::SmoothStep(-0.02, 0.05, Here)};
		}

		/**
		 * The hit: a shock from the LED wall outward over every screen, .11 of a beat a rank, and the fire it leaves.
		 */
		TArray<FPicture> Blast(const double Beat)
		{
			TArray<FPicture> Pictures = {{.Layers = {BlastOf(0.0, Beat)}}};

			for (int32 Panel = 0; Panel < ScreenPanels::Count; ++Panel)
			{
				if (Opening::RankOf(ScreenPanels::All()[Panel]) == 0.0)
				{
					Pictures[0].Panels.Add(Panel);
				}
			}

			AddByRank(Pictures, 0.0, [Beat](const double Rank, bool) {
				return BlastOf(Rank, Beat);
			});

			return Pictures;
		}

		/**
		 * The edge until the skin has caught on every screen, and the skin over it.
		 */
		TArray<FPicture> EdgeAndSkin(const double Beat)
		{
			TArray<FPicture> Pictures = Edge(Beat);

			if (Beat >= Opening::IgnitionBeat)
			{
				Pictures.Append(Skin(Beat));
			}

			return Pictures;
		}

		/**
		 * The skin as it breaks into the sun, by a step of the glitch: the fire hangs still wherever the pictures
		 * are torn, and the sun stands over it in the strips that have changed. Its last steps tear the whole sun.
		 */
		TArray<FPicture> Glitch(const int32 Place, const double Beat)
		{
			const Opening::FGlitchStep& Step = Opening::GlitchSteps()[Place];
			const FScreenTear Tear{.Torn = static_cast<float>(Step.Torn), .Step = Place};
			TArray<FPicture> Pictures;

			if (Step.Sun < 1.0)
			{
				const double Hung = Step.Torn > 0.0 ? Step.Beat : Beat;
				Pictures = Skin(Hung);

				for (FPicture& Picture : Pictures)
				{
					Picture.Beat = Hung;
				}
			}

			if (Step.Sun > 0.0)
			{
				for (FPicture& Picture : Crossing(Beat))
				{
					Picture.Crossing = ScreenText::StageCrossingStrips;
					Picture.Crossed = Step.Sun;
					Pictures.Add(MoveTemp(Picture));
				}
			}

			for (FPicture& Picture : Pictures)
			{
				Picture.Tear = Tear;
			}

			return Pictures;
		}
	}

	TArray<FPicture> PicturesAt(const FScreenState& Screens, const double Beat)
	{
		if (const TOptional<int32> Step = Opening::GlitchAt(Beat))
		{
			return Glitch(*Step, Beat);
		}

		if (Beat < Opening::CrossingBeat)
		{
			return EdgeAndSkin(Beat);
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

		return Beat < Opening::Beats ? TArray<FPicture>() : Blast(Beat);
	}

	double RemainingAt(const double Beat)
	{
		return 1.0 - Envelope::SoftFade(Beat, Opening::Beats + GivingBeat, Opening::Beats + Opening::RingBeats);
	}
}

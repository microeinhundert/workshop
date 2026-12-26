#include "Stage/RoomLights.h"

#include "Algo/AnyOf.h"

#include "FixtureOptics.h"
#include "PixelLines.h"
#include "RigLights.h"
#include "Screens/ScreenPictures.h"
#include "StrobeField.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The brightest picture the show puts on the screens, a share of the opening's
		 * (`ScreenPictures::BrightnessOf`): the chevrons in act 4's first bar.
		 */
		constexpr double BrightestPicture = 1.39;

		/**
		 * How far ahead of a command the limit is asked whether it will leave a flash out, seconds: as long as the
		 * longest span it counts flashes over.
		 */
		constexpr double AheadSeconds = 5.0;

		/**
		 * The step it looks ahead in, seconds: the desk's.
		 */
		constexpr double AheadStep = 1.0 / 44.0;

		/**
		 * The share of its light a light shows that has gone on since the last step asked for it: all of it, but no
		 * more than the step let pass where the limit holds the light, or where it has risen since by a swing, which
		 * the next step has yet to ask for.
		 */
		double PassedSince(const double Asked, const double Passed, const bool bIsLimited, const double Swing)
		{
			const bool bIsHeld = bIsLimited || Asked - Passed >= Swing;

			return bIsHeld && Asked > Passed ? Passed / Asked : 1.0;
		}

		/**
		 * Whether the pixel lines' light can swing by a flash with no further command: patterns run along so many of
		 * their tubes, and so bright, that their crests alone hold as much.
		 */
		bool CanPatternsFlash(const TConstArrayView<FPixelTubeState> Tubes)
		{
			double Crests = 0.0;

			for (int32 Place = 0; Place < PixelTubeCount; ++Place)
			{
				const FPixelTubeState& Tube = Tubes[Place];
				const bool bRuns = Tube.Source == EPixelLineSource::Runner || Tube.Source == EPixelLineSource::Wave;
				Crests += bRuns && PixelLines::HasTube(Place / PixelTubesPerLine, Place % PixelTubesPerLine) ? Tube.Level : 0.0;
			}

			return Crests / PixelLines::TubeCount() >= FFlickerLimit::Swing;
		}
	}

	void FRoomLights::Ask(const FShowFrame& Frame, const double DeviceSeconds, const double Span, FAsked& Asked)
	{
		Asked.Sources.SetNum(LightCount);

		/**
		 * Takes a light down: its level, that of its own at full, the flash it is in and when that began on the
		 * devices' clock.
		 */
		const auto Take = [&Asked](const int32 Light, const double Level, const double Full, const double Flashed, const TOptional<double>& BeganAt) {
			Asked.Levels[Light] = Level;
			Asked.Fulls[Light] = Full;
			Asked.Flashes[Light] = Flashed;
			Asked.Sources[Light] = {.Light = Level * Flashed, .BeganAt = BeganAt};
		};

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FFixtureState& Head = Frame.Fixtures[Id];
			const FFlash Flash = FixtureOptics::FlashIn(Head.ShutterMode, Head.StrobeRate, Id, DeviceSeconds, Span);
			Take(Id, RigLights::Output(Head) / FixtureCount, 1.0 / FixtureCount, Flash.Light, Flash.BeganAt);
		}

		for (int32 Index = 0; Index < StrobeCount; ++Index)
		{
			const FStrobeState& Strobe = Frame.Strobes[Index];
			const FFlash Flash = StrobeField::FlashIn(Strobe, Index, Span);
			Take(FixtureCount + Index, StrobeField::ShareOf(StrobeField::AskedOf(Strobe)), 1.0 / StrobeCount, Flash.Light, Flash.BeganAt ? DeviceSeconds - Strobe.SinceStart + *Flash.BeganAt : Flash.BeganAt);
		}

		for (int32 Line = 0; Line < PixelLineCount; ++Line)
		{
			// A line in one colour is at full where that colour is: a red line's full light is under a third of a white
			// one's, and it strikes as hard.
			const FLinearColor Light = PixelLines::AskedOf(Frame.PixelTubes, Line, Frame.Picture);
			const double Level = Light.GetLuminance();
			const double Brightest = Light.GetMax();
			Take(FirstLine + Line, Level, (Level > 0.0 ? Level / Brightest : 1.0) / PixelLineCount, 1.0, {});
		}

		Take(Screens, ScreenPictures::BrightnessOf(Frame.Picture, Frame.Show.Screens.WallLevel) / BrightestPicture, 1.0, 1.0, {});
	}

	void FRoomLights::FSoftened::Play(FAsked& Asked, const double WorldSeconds)
	{
		for (int32 Light = 0; Light < Screens; ++Light)
		{
			const bool bIsStrobe = Light >= FixtureCount && Light < FirstLine;
			const double Full = Asked.Fulls[Light];
			FFlickerLimit::FSource& Source = Asked.Sources[Light];
			double& Level = Asked.Levels[Light];
			const double Given = Lights[Light].Play({.Level = Level / Full, .Share = Asked.Flashes[Light], .bFlashes = bIsStrobe || Source.BeganAt.IsSet()}, WorldSeconds);

			if (bIsStrobe)
			{
				double& LampLevel = LampLevels[Light - FixtureCount];
				LampLevel = Level > 0.0 ? Level : LampLevel;
				Level = LampLevel;
			}

			Asked.Flashes[Light] = Level > 0.0 ? FMath::Min(Given / (Level / Full), 1.0) : 1.0;
			Source = {.Light = Level * Asked.Flashes[Light]};
		}
	}

	void FRoomLights::Soften(const bool bShouldSoften)
	{
		if (Softened.IsSet() == bShouldSoften)
		{
			return;
		}

		Softened.Reset();

		if (bShouldSoften)
		{
			Softened.Emplace();
		}
	}

	void FRoomLights::Play(const FShowFrame& Asked, const FFlickerLimit::FStep& Step)
	{
		Ask(Asked, Step.DeviceSeconds, AheadStep, Last);

		for (int32 Index = 0; Index < StrobeCount; ++Index)
		{
			// A glow outlasts the cue that lit it, in that cue's colour.
			const bool bIsAsked = Last.Levels[FixtureCount + Index] > 0.0;
			Strobes[Index] = Softened && !bIsAsked ? Strobes[Index] : Asked.Strobes[Index];
		}

		if (Softened)
		{
			Softened->Play(Last, Step.WorldSeconds);
		}

		Limit.Play(Step, Last.Sources);

		for (int32 Light = 0; Light < LightCount; ++Light)
		{
			const double Share = Last.Flashes[Light] * Limit.Passed(Light);
			const double Level = Last.Levels[Light];
			Most[Light] = bIsFrameNew ? Share * Level : FMath::Max(Most[Light], Share * Level);
			Shown[Light] = Level > 0.0 ? FMath::Min(Most[Light] / Level, 1.0) : Share;
		}

		bIsFrameNew = false;
	}

	void FRoomLights::StartFrame()
	{
		Before = Shown;
		bIsFrameNew = true;
	}

	void FRoomLights::Show(FShowFrame& Frame) const
	{
		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Frame.Fixtures[Id].Flashed = Shown[Id];
		}

		for (int32 Index = 0; Index < StrobeCount; ++Index)
		{
			Frame.Strobes[Index] = Strobes[Index];
			Frame.Strobes[Index].Flashed = Shown[FixtureCount + Index];
		}

		// Between two steps the lines have run on and the picture may already be another than the one the limit last
		// saw: neither shows brighter than that until the next step has asked.
		for (int32 Line = 0; Line < PixelLineCount; ++Line)
		{
			const int32 Light = FirstLine + Line;
			const double Passed = PassedSince(PixelLines::ShareOf(Frame.PixelTubes, Line, Frame.Picture), Last.Levels[Light] * Shown[Light], Shown[Light] < 1.0, FFlickerLimit::Swing / PixelLineCount);

			for (int32 Tube = 0; Tube < PixelTubesPerLine; ++Tube)
			{
				Frame.PixelTubes[PixelLines::PlaceIn(Line, Tube)].Passed = Passed;
			}
		}

		const double Picture = ScreenPictures::BrightnessOf(Frame.Picture, Frame.Show.Screens.WallLevel) / BrightestPicture;
		Frame.Show.Screens.WallLevel *= PassedSince(Picture, Last.Levels[Screens] * Shown[Screens], Shown[Screens] < 1.0, FFlickerLimit::Swing);
	}

	bool FRoomLights::HasChanged() const
	{
		return Shown != Before;
	}

	void FRoomLights::OnClockSet()
	{
		Limit.OnClockSet();
	}

	int32 FRoomLights::HeldBack() const
	{
		return Limit.HeldBack();
	}

	bool FRoomLights::AreScreensHeldBack() const
	{
		return Shown[Screens] < 1.0;
	}

	int32 FRoomLights::StepsAhead(const double DeviceSpeed)
	{
		return FMath::CeilToInt32(AheadSeconds * DeviceSpeed / AheadStep);
	}

	bool FRoomLights::WouldHoldBack(FShowFrame Asked, FFlickerLimit::FStep Step, const FRunOn& RunOn) const
	{
		FFlickerLimit Ahead = Limit;
		const int32 HeldBefore = Ahead.HeldBack();
		TOptional<FSoftened> SoftenedAhead = Softened;
		FAsked AskedAhead;
		const double DeviceStep = AheadStep;
		const bool bCanPatternsFlash = CanPatternsFlash(Asked.PixelTubes);
		Step.WorldSeconds = DeviceStep / FMath::Max(Step.DeviceSpeed, UE_SMALL_NUMBER);

		for (int32 Played = 0; Played * Step.WorldSeconds < AheadSeconds; ++Played)
		{
			Ask(Asked, Step.DeviceSeconds, DeviceStep, AskedAhead);

			// A room in which nothing flashes stays as this step leaves it.
			const bool bFlashes = RunOn || bCanPatternsFlash || Algo::AnyOf(AskedAhead.Sources, [](const FFlickerLimit::FSource& Source) {
				return Source.BeganAt.IsSet();
			});

			if (SoftenedAhead)
			{
				SoftenedAhead->Play(AskedAhead, Step.WorldSeconds);
			}

			Ahead.Play(Step, AskedAhead.Sources);

			if (Ahead.HeldBack() > HeldBefore || !bFlashes)
			{
				break;
			}

			Step.DeviceSeconds += DeviceStep;

			if (RunOn)
			{
				RunOn((Played + 1) * DeviceStep, Asked);
			}

			for (FStrobeState& Strobe : Asked.Strobes)
			{
				Strobe.SinceStart += DeviceStep;
			}

			for (FPixelTubeState& Tube : Asked.PixelTubes)
			{
				Tube.SinceStart += DeviceStep;
			}
		}

		return Ahead.HeldBack() > HeldBefore;
	}
}

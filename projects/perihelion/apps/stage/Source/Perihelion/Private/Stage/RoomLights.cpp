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
		 * How far the room's lights have strayed from what the last step let pass, by the moment of a frame after it.
		 */
		struct FStray
		{
			/**
			 * What those that are brighter give more, together.
			 */
			double Rise = 0.0;

			/**
			 * What those that are darker give less, together.
			 */
			double Fall = 0.0;

			/**
			 * Counts a light by how much more it gives than the step let pass, below 0 for less.
			 */
			void Add(const double More)
			{
				Rise += FMath::Max(More, 0.0);
				Fall += FMath::Max(-More, 0.0);
			}

			/**
			 * Whether it could make a flash the limit does not see: of two frames that each stay within half a swing
			 * of one step, neither is a swing brighter than the other.
			 */
			bool CanFlash() const
			{
				constexpr double Most = FFlickerLimit::Swing / 2.0;

				return Rise >= Most || Fall >= Most;
			}
		};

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

	void FRoomLights::Show(FShowFrame& Frame, const FShowFrame& Step) const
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

		// Between two steps the pictures and what runs along the lines have gone on, each light no brighter than the
		// step let pass where the limit holds it.
		TStaticArray<double, LightCount> Passed = Shown;
		FStray Stray;

		/**
		 * Takes what the frame asks of a light.
		 */
		const auto Take = [this, &Passed, &Stray](const int32 Light, const double Asked) {
			const double Given = Last.Levels[Light] * Shown[Light];
			Passed[Light] = Shown[Light] < 1.0 && Asked > Given ? Given / Asked : 1.0;
			Stray.Add(Asked * Passed[Light] - Given);
		};

		for (int32 Line = 0; Line < PixelLineCount; ++Line)
		{
			Take(FirstLine + Line, PixelLines::ShareOf(Frame.PixelTubes, Line, Frame.Picture));
		}

		Take(Screens, ScreenPictures::BrightnessOf(Frame.Picture, Frame.Show.Screens.WallLevel) / BrightestPicture);

		// A flash that falls between two steps, bright or dark, is one the limit never sees: the frame shows them as
		// they were at the step.
		if (Stray.CanFlash())
		{
			Frame.ScreenUses = Step.ScreenUses;
			Frame.Picture = Step.Picture;
			Frame.HeldPictureClock = Step.Show.Clock;
			Frame.Show.Screens = Step.Show.Screens;
			Frame.PixelTubes = Step.PixelTubes;
			Passed = Shown;
		}

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			Frame.PixelTubes[Place].Passed = Passed[FirstLine + Place / PixelTubesPerLine];
		}

		Frame.Show.Screens.WallLevel *= Passed[Screens];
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

#include "Stage/RoomLights.h"

#include "Algo/AnyOf.h"

#include "FixtureOptics.h"
#include "PanelsLight.h"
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
		 * How far ahead of a command the limit is asked whether it will leave a
		 * flash out, seconds: as long as the longest span it counts flashes over.
		 */
		constexpr double AheadSeconds = 5.0;

		/**
		 * The step it looks ahead in, seconds: the desk's.
		 */
		constexpr double AheadStep = 1.0 / 44.0;

		/**
		 * What a group of LED panels gives in a frame, by its place, as a share of the screens' full light.
		 */
		double ShareOfGroup(const FShowFrame& Frame, const int32 Group)
		{
			return ScreenPictures::BrightnessOf(Frame.Picture.Groups[Group], Frame.Show.Screens.WallLevel) / BrightestPicture;
		}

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
				constexpr double Most = FFlashCount::Swing / 2.0;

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

			return Crests / PixelLines::TubeCount() >= FFlashCount::Swing;
		}
	}

	void FRoomLights::Ask(const FShowFrame& Frame, const FDeviceSeconds DeviceSeconds, const double Span, FAsked& Asked)
	{
		Asked.Sources.SetNum(LightCount);

		/**
		 * Takes a light down: its level, that of its own at full, the
		 * flash it is in and when that began on the devices' clock.
		 */
		const auto Take = [&Asked](const int32 Light, const double Level, const double Full, const double Flashed, const TOptional<FDeviceSeconds>& BeganAt) {
			Asked.Levels[Light] = Level;
			Asked.Fulls[Light] = Full;
			Asked.Flashes[Light] = Flashed;
			Asked.Sources[Light] = {.Light = Level * Flashed, .BeganAt = BeganAt};
		};

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FFixtureState& Head = Frame.Fixtures[Id];
			const FFlash Flash = FixtureOptics::FlashIn(Head.ShutterMode, Head.StrobeRate, Id, DeviceSeconds.Value, Span);
			Take(Id, RigLights::Output(Head) / FixtureCount, 1.0 / FixtureCount, Flash.Light, Flash.BeganAt ? FDeviceSeconds(*Flash.BeganAt) : TOptional<FDeviceSeconds>());
		}

		for (int32 Index = 0; Index < StrobeCount; ++Index)
		{
			const FStrobeState& Strobe = Frame.Strobes[Index];
			const FFlash Flash = StrobeField::FlashIn(Strobe, Index, Span);
			Take(FixtureCount + Index, StrobeField::ShareOf(StrobeField::AskedOf(Strobe)), 1.0 / StrobeCount, Flash.Light, Flash.BeganAt ? DeviceSeconds - Strobe.SinceStart + *Flash.BeganAt : TOptional<FDeviceSeconds>());
		}

		for (int32 Line = 0; Line < PixelLineCount; ++Line)
		{
			// A line in one colour is at full where that colour is: a red line's
			// full light is under a third of a white one's, and it strikes as hard.
			const FLinearColor Light = PixelLines::AskedOf(Frame, Line);
			const double Level = Light.GetLuminance();
			// Not `GetMax`, which counts the opacity too: a dim colour's light would then be its own full.
			const double Brightest = FMath::Max3(Light.R, Light.G, Light.B);
			Take(FirstLine + Line, Level, (Level > 0.0 ? Level / Brightest : 1.0) / PixelLineCount, 1.0, {});
		}

		for (int32 Group = 0; Group < PanelGroupCount; ++Group)
		{
			Take(FirstGroup + Group, ShareOfGroup(Frame, Group), 1.0, 1.0, {});
			Asked.Sources[FirstGroup + Group].Group = Group;
		}
	}

	void FRoomLights::ShowPictures(const TStaticArray<double, LightCount>& Passed, FShowFrame& Frame)
	{
		// The walls' master level holds what the panels are held by together, and each group's own share the rest.
		double Together = 0.0;

		for (int32 Group = 0; Group < PanelGroupCount; ++Group)
		{
			Together = FMath::Max(Together, Passed[FirstGroup + Group]);
		}

		for (int32 Group = 0; Group < PanelGroupCount; ++Group)
		{
			Frame.PanelsPassed[Group] = Together > 0.0 ? Passed[FirstGroup + Group] / Together : 1.0;
		}

		Frame.Show.Screens.WallLevel *= Together;
		Frame.Picture = Frame.Picture.HeldTo(Frame.PanelsPassed);

		// A line that shows the screens shows the wall as it is held already.
		const double OnLines = FMath::Max(Frame.PanelsPassed[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Wall)], UE_SMALL_NUMBER);

		for (int32 Place = 0; Place < PixelTubeCount; ++Place)
		{
			FPixelTubeState& Tube = Frame.PixelTubes[Place];
			const double Share = Passed[FirstLine + Place / PixelTubesPerLine];
			Tube.Passed = Tube.Source == EPixelLineSource::Screens ? FMath::Min(Share / OnLines, 1.0) : Share;
		}
	}

	void FRoomLights::FSoftened::Play(FAsked& Asked, const double WorldSeconds)
	{
		for (int32 Light = 0; Light < LightCount; ++Light)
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
			Source = {.Light = Level * Asked.Flashes[Light], .Group = Source.Group};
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
			const double Unheld = Last.Flashes[Light] * Level;
			Most[Light] = bIsFrameNew ? Share * Level : FMath::Max(Most[Light], Share * Level);
			MostUnheld[Light] = bIsFrameNew ? Unheld : FMath::Max(MostUnheld[Light], Unheld);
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

		// Between two steps the pictures and what runs along the lines have gone on,
		// each light no brighter than the step let pass where the limit holds it.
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
			Take(FirstLine + Line, PixelLines::ShareOf(Frame, Line));
		}

		for (int32 Group = 0; Group < PanelGroupCount; ++Group)
		{
			Take(FirstGroup + Group, ShareOfGroup(Frame, Group));
		}

		// A flash that falls between two steps, bright or dark, is one the
		// limit never sees: the frame shows them as they were at the step.
		if (Stray.CanFlash())
		{
			Frame.ScreenUses = Step.ScreenUses;
			Frame.Picture = Step.Picture;
			Frame.HeldPictureClock = Step.Show.Clock;
			Frame.Show.Screens = Step.Show.Screens;
			Frame.Show.Source = Step.Show.Source;
			Frame.PixelTubes = Step.PixelTubes;
			Passed = Shown;
		}

		ShowPictures(Passed, Frame);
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
		for (int32 Light = FirstGroup; Light < LightCount; ++Light)
		{
			// Both over the frame's steps, and neither more than the last of them
			// asks for, which is all a frame shows. A swell keeps both back alike.
			if (Most[Light] < FMath::Min(MostUnheld[Light], Last.Levels[Light]))
			{
				return true;
			}
		}

		return false;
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

			for (FStrobeState& Strobe : Asked.Strobes)
			{
				Strobe.SinceStart += DeviceStep;
			}

			for (FPixelTubeState& Tube : Asked.PixelTubes)
			{
				Tube.SinceStart += DeviceStep;
			}

			// Behind the clocks, so that a frame it plays anew has them as they are then.
			if (RunOn)
			{
				RunOn((Played + 1) * DeviceStep, Asked);
			}
		}

		return Ahead.HeldBack() > HeldBefore;
	}
}

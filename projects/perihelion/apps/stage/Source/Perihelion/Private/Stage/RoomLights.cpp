#include "Stage/RoomLights.h"

#include "Algo/AnyOf.h"

#include "FixtureOptics.h"
#include "Image/ExposureRides.h"
#include "RigLights.h"
#include "StrobeField.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The brightest picture the show puts on the screens, a share of the opening's
		 * (`FExposureRides::ScreenBrightness`): act 3's rings.
		 */
		constexpr double BrightestPicture = 1.6;

		/**
		 * How far ahead of a command the limit is asked whether it will leave a flash out, seconds: as long as the
		 * longest span it counts flashes over.
		 */
		constexpr double AheadSeconds = 5.0;

		/**
		 * The step it looks ahead in, seconds: the desk's.
		 */
		constexpr double AheadStep = 1.0 / 44.0;
	}

	void FRoomLights::Ask(const FShowFrame& Frame, const double DeviceSeconds, const double Span, FAsked& Asked)
	{
		Asked.Sources.SetNum(LightCount);

		/**
		 * Takes a light down: its level, the flash it is in and when that began on the devices' clock.
		 */
		const auto Take = [&Asked](const int32 Light, const double Level, const double Flashed, const TOptional<double>& BeganAt) {
			Asked.Levels[Light] = Level;
			Asked.Flashes[Light] = Flashed;
			Asked.Sources[Light] = {.Light = Level * Flashed, .BeganAt = BeganAt};
		};

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FFixtureState& Head = Frame.Fixtures[Id];
			const FFlash Flash = FixtureOptics::FlashIn(Head.ShutterMode, Head.StrobeRate, Id, DeviceSeconds, Span);
			Take(Id, RigLights::Output(Head) / FixtureCount, Flash.Light, Flash.BeganAt);
		}

		for (int32 Index = 0; Index < StrobeCount; ++Index)
		{
			const FStrobeState& Strobe = Frame.Strobes[Index];
			const FFlash Flash = StrobeField::FlashIn(Strobe, Index, Span);
			Take(FixtureCount + Index, StrobeField::ShareOf(StrobeField::AskedOf(Strobe)), Flash.Light, Flash.BeganAt ? DeviceSeconds - Strobe.SinceStart + *Flash.BeganAt : Flash.BeganAt);
		}

		Take(Screens, FExposureRides::ScreenBrightness(Frame.Show.Screens) / BrightestPicture, 1.0, {});
	}

	void FRoomLights::Play(const FShowFrame& Asked, const FFlickerLimit::FStep& Step)
	{
		Ask(Asked, Step.DeviceSeconds, AheadStep, Last);
		Limit.Play(Step, Last.Sources);

		for (int32 Light = 0; Light < LightCount; ++Light)
		{
			const double Share = Last.Flashes[Light] * Limit.Passed(Light);
			const double Level = Last.Levels[Light];
			Most[Light] = bIsFrameNew ? Share * Level : FMath::Max(Most[Light], Share * Level);
			Shown[Light] = Level > 0.0 ? FMath::Min(Most[Light] / Level, 1.0) : Share;
		}

		Strobes = Asked.Strobes;
		AskedScreens = Asked.Show.Screens;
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

		// Between two steps the picture may already be another than the one the limit last saw: it shows no brighter
		// than that until the next step has asked.
		const double Asked = FExposureRides::ScreenBrightness(Frame.Show.Screens);
		const double Passed = FExposureRides::ScreenBrightness(AskedScreens) * Shown[Screens];
		const bool bIsHeld = Shown[Screens] < 1.0 || Asked - Passed >= FFlickerLimit::Swing * BrightestPicture;
		Frame.Show.Screens.WallLevel *= bIsHeld && Asked > Passed ? Passed / Asked : 1.0;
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

	bool FRoomLights::WouldHoldBack(FShowFrame Asked, FFlickerLimit::FStep Step) const
	{
		FFlickerLimit Ahead = Limit;
		const int32 HeldBefore = Ahead.HeldBack();
		FAsked AskedAhead;
		const double DeviceStep = AheadStep;
		Step.WorldSeconds = DeviceStep / FMath::Max(Step.DeviceSpeed, UE_SMALL_NUMBER);

		for (double World = 0.0; World < AheadSeconds; World += Step.WorldSeconds)
		{
			Ask(Asked, Step.DeviceSeconds, DeviceStep, AskedAhead);
			Ahead.Play(Step, AskedAhead.Sources);

			// A room in which nothing flashes stays as this step leaves it.
			if (Ahead.HeldBack() > HeldBefore || !Algo::AnyOf(AskedAhead.Sources, [](const FFlickerLimit::FSource& Source) {
				return Source.BeganAt.IsSet();
			}))
			{
				break;
			}

			Step.DeviceSeconds += DeviceStep;

			for (FStrobeState& Strobe : Asked.Strobes)
			{
				Strobe.SinceStart += DeviceStep;
			}
		}

		return Ahead.HeldBack() > HeldBefore;
	}
}

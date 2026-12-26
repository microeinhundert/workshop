#include "Stage/FlashForecaster.h"

namespace Perihelion
{
	FFlashForecaster::~FFlashForecaster()
	{
		if (Newest)
		{
			Newest->bIsOvertaken = true;
		}

		Wait();
	}

	void FFlashForecaster::Tell(const bool bIsHeldBack)
	{
		Overtake();
		Newest->Found = ForecastOf(bIsHeldBack);
	}

	void FFlashForecaster::Run(FLook Look)
	{
		Overtake();

		Task = UE::Tasks::Launch(TEXT("FlashForecaster"), [Run = Newest.ToSharedRef(), Look = MoveTemp(Look)]() {
			if (!Run->bIsOvertaken)
			{
				Run->Found = ForecastOf(Look(Run->bIsOvertaken));
			}
		}, UE::Tasks::Prerequisites(Task), UE::Tasks::ETaskPriority::BackgroundNormal);
	}

	EPerihelionFlashForecast FFlashForecaster::Forecast() const
	{
		return Newest ? Newest->Found.load() : EPerihelionFlashForecast::NoneHeldBack;
	}

	void FFlashForecaster::Wait() const
	{
		if (Task.IsValid())
		{
			Task.Wait();
		}
	}

	EPerihelionFlashForecast FFlashForecaster::ForecastOf(const bool bIsHeldBack)
	{
		return bIsHeldBack ? EPerihelionFlashForecast::SomeHeldBack : EPerihelionFlashForecast::NoneHeldBack;
	}

	void FFlashForecaster::Overtake()
	{
		if (Newest)
		{
			Newest->bIsOvertaken = true;
		}

		Newest = MakeShared<FRun>();
	}
}

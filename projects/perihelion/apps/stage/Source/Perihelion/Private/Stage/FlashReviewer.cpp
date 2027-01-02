#include "Stage/FlashReviewer.h"

namespace Perihelion
{
	FFlashReviewer::~FFlashReviewer()
	{
		Await();
		Wait();
	}

	void FFlashReviewer::Follow(const TSharedPtr<const FLoadedScore>& Score)
	{
		bIsAwaiting = false;

		if (Newest ? &*Newest->Review->Score() == Score.Get() : !Score)
		{
			if (Newest && Newest->bIsStopped && !Newest->bIsFinished)
			{
				GoOn();
			}

			return;
		}

		if (Newest)
		{
			Last = Newest->bIsFinished ? TSharedPtr<const FFlashReview>(Newest->Review) : Last;
			Newest->bIsStopped = true;
		}

		Newest = Score ? MakeShared<FRun>(Score.ToSharedRef(), Last) : TSharedPtr<FRun>();

		if (Newest)
		{
			GoOn();
		}
	}

	void FFlashReviewer::Await()
	{
		bIsAwaiting = true;

		if (Newest)
		{
			Newest->bIsStopped = true;
		}
	}

	void FFlashReviewer::GoOn()
	{
		Newest->bIsStopped = false;
		Task = UE::Tasks::Launch(TEXT("FlashReviewer"), [Run = Newest.ToSharedRef()]() {
			if (!Run->bIsFinished && Run->Review->Run(Run->Before.Get(), Run->bIsStopped))
			{
				Run->Before.Reset();
				Run->bIsFinished = true;
			}
		}, UE::Tasks::Prerequisites(Task), UE::Tasks::ETaskPriority::BackgroundNormal);
	}

	bool FFlashReviewer::IsLooking() const
	{
		return bIsAwaiting || (Newest && !Newest->bIsFinished);
	}

	TSharedPtr<const FFlashReview> FFlashReviewer::Review() const
	{
		return Newest && !IsLooking() ? TSharedPtr<const FFlashReview>(Newest->Review) : nullptr;
	}

	void FFlashReviewer::Wait() const
	{
		if (Task.IsValid())
		{
			Task.Wait();
		}
	}
}

#include "Warning/FlashWarning.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Framework/Application/SlateApplication.h"
#include "Styling/CoreStyle.h"
#include "Styling/SlateTypes.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SCheckBox.h"
#include "Widgets/Layout/SBackgroundBlur.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SDPIScaler.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SWindow.h"
#include "Widgets/Text/STextBlock.h"

#include "Flash.h"
#include "Warning/FlashCurve.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The panel's content, pixels wide.
		 */
		constexpr float ContentWidth = 440.0f;

		/**
		 * Between the panel's edge and its content.
		 */
		constexpr float PanelPadding = 40.0f;

		/**
		 * Between a control's edge and the outside of the ring that shows its focus.
		 */
		constexpr float RingGap = 5.0f;

		/**
		 * The least the panel stands clear of the window's edges.
		 */
		constexpr double PanelMargin = 32.0;

		/**
		 * The lines of a window from which on the panel grows with it.
		 */
		constexpr double DesignLines = 1080.0;

		/**
		 * How long it takes to ease in or away, and the switch across, seconds.
		 */
		constexpr float EaseSeconds = 0.3f;

		/**
		 * How far below its place the panel comes in from and leaves to.
		 */
		constexpr float RiseFrom = 12.0f;

		/**
		 * How far out of focus the stage behind stands.
		 */
		constexpr float BlurStrength = 14.0f;

		/**
		 * The switch, across.
		 */
		constexpr float SwitchWidth = 46.0f;

		/**
		 * The switch, from top to bottom.
		 */
		constexpr float SwitchHeight = 28.0f;

		/**
		 * The switch's round knob.
		 */
		constexpr float KnobSize = 22.0f;

		/**
		 * How far the knob stands within the switch's track.
		 */
		constexpr float KnobInset = (SwitchHeight - KnobSize) / 2.0f;

		/**
		 * How round the controls' corners are.
		 */
		constexpr float ControlRadius = 12.0f;

		/**
		 * A colour of the panel's as it is picked, `RRGGBB`, with how much of it covers what is behind.
		 */
		FLinearColor Picked(const TCHAR* const Hex, const float Opacity = 1.0f)
		{
			return FLinearColor::FromSRGBColor(FColor::FromHex(Hex)).CopyWithNewOpacity(Opacity);
		}

		/**
		 * The text's sizes, pixels of the design.
		 */
		enum class ETextSize : uint8
		{
			/**
			 * What a control's caption says.
			 */
			Caption = 14,

			/**
			 * What the text and the controls say.
			 */
			Text = 16,

			/**
			 * The headline.
			 */
			Headline = 28
		};

		/**
		 * The colours and the boxes of the panel.
		 */
		struct FLook
		{
			/**
			 * What the headline and the controls are written in.
			 */
			FLinearColor Ink = Picked(TEXT("F5F6F8"));

			/**
			 * What the text is written in.
			 */
			FLinearColor Quiet = Picked(TEXT("B9BDC7"));

			/**
			 * What a softened flash glows in: the switch across, and the pictogram's hills.
			 */
			FLinearColor Glow = Picked(TEXT("FFB454"));

			/**
			 * The switch's track while the flashes flash.
			 */
			FLinearColor Track = Picked(TEXT("F5F6F8"), 0.24f);

			/**
			 * What is written on the button, and the knob on its glowing track.
			 */
			FLinearColor OnBright = Picked(TEXT("131418"));

			/**
			 * What dims the stage behind.
			 */
			FLinearColor Dim = Picked(TEXT("050608"), 0.62f);

			/**
			 * The panel. Its edge covers what is behind: a sheer one Slate draws brighter round the corners than along
			 * the sides.
			 */
			FSlateRoundedBoxBrush Panel = FSlateRoundedBoxBrush(Picked(TEXT("17181C"), 0.94f), 24.0f, Picked(TEXT("34363D")), 1.0f);

			/**
			 * The switch's track, white, tinted where it is used.
			 */
			FSlateRoundedBoxBrush Pill = FSlateRoundedBoxBrush(FLinearColor::White, SwitchHeight / 2.0f);

			/**
			 * The switch's knob, white, tinted where it is used.
			 */
			FSlateRoundedBoxBrush Disc = FSlateRoundedBoxBrush(FLinearColor::White, KnobSize / 2.0f);

			/**
			 * The ring round the control that has the focus.
			 */
			FSlateRoundedBoxBrush Ring = FSlateRoundedBoxBrush(FLinearColor::Transparent, ControlRadius + RingGap, Picked(TEXT("F5F6F8")), 2.0f);

			/**
			 * The switch's row, at rest, under the pointer and pressed.
			 */
			FCheckBoxStyle Choice;

			/**
			 * The button, at rest, under the pointer and pressed.
			 */
			FButtonStyle Start;

			/**
			 * Fills the controls' states.
			 */
			FLook()
			{
				/**
				 * The switch's row with so much white over the panel.
				 */
				const auto Row = [](const float White) {
					return FSlateRoundedBoxBrush(Picked(TEXT("FFFFFF"), White), ControlRadius);
				};
				const FSlateRoundedBoxBrush Rest = Row(0.06f);
				const FSlateRoundedBoxBrush Hovered = Row(0.10f);
				const FSlateRoundedBoxBrush Pressed = Row(0.04f);
				Choice.SetCheckBoxType(ESlateCheckBoxType::ToggleButton);
				Choice.SetUncheckedImage(Rest).SetUncheckedHoveredImage(Hovered).SetUncheckedPressedImage(Pressed);
				Choice.SetCheckedImage(Rest).SetCheckedHoveredImage(Hovered).SetCheckedPressedImage(Pressed);

				Start.SetNormal(FSlateRoundedBoxBrush(Ink, ControlRadius));
				Start.SetHovered(FSlateRoundedBoxBrush(FLinearColor::White, ControlRadius));
				Start.SetPressed(FSlateRoundedBoxBrush(Picked(TEXT("C9CCD4")), ControlRadius));
				Start.SetNormalPadding(FMargin(0.0f)).SetPressedPadding(FMargin(0.0f));
			}

			/**
			 * The one look every warning wears.
			 */
			static const FLook& Get()
			{
				static const FLook Look;

				return Look;
			}
		};

		/**
		 * A control whose focus the panel shows as a ring, in place of the dotted box Slate would draw.
		 */
		template <typename WidgetType> class TPanelControl final : public WidgetType
		{
		protected:
			/**
			 * None: `Ringed` shows the focus.
			 */
			const FSlateBrush* GetFocusBrush() const override
			{
				return nullptr;
			}
		};

		/**
		 * A control in the ring it wears while it has the focus.
		 */
		TSharedRef<SWidget> Ringed(const TSharedRef<SWidget>& Control)
		{
			/**
			 * The ring, or nothing.
			 */
			const auto Border = [WeakControl = Control.ToWeakPtr()]() -> const FSlateBrush* {
				const TSharedPtr<SWidget> Within = WeakControl.Pin();

				return Within && Within->HasAnyUserFocus().IsSet() ? &FLook::Get().Ring : FCoreStyle::Get().GetBrush("NoBorder");
			};

			return SNew(SBorder).Padding(RingGap).BorderImage_Lambda(Border)[Control];
		}

		/**
		 * A line or a paragraph of the panel's, all in one typeface and one weight.
		 */
		TSharedRef<STextBlock> Written(const FText& Words, const ETextSize Size, const FLinearColor& Color)
		{
			// Slate takes points, 72 to its 96 pixels.
			constexpr float PointsAPixel = 0.75f;
			const FSlateFontInfo Font = FCoreStyle::GetDefaultFontStyle("Medium", static_cast<float>(Size) * PointsAPixel);

			return SNew(STextBlock).Text(Words).Font(Font).ColorAndOpacity(Color);
		}

		/**
		 * Adds a widget below those a stack holds, so far below the last one, and as far in as the controls' rings
		 * stand out where it wears none.
		 */
		void Stack(SVerticalBox& Holder, const float Below, const TSharedRef<SWidget>& Widget, const float Inset = RingGap)
		{
			Holder.AddSlot().AutoHeight().Padding(Inset, Below, Inset, 0.0f)[Widget];
		}

		/**
		 * A value on its way to 0 or 1 a step later, over `EaseSeconds` from end to end.
		 */
		float Stepped(const float Value, const bool bIsTowardOne, const float DeltaTime)
		{
			return FMath::Clamp(Value + (bIsTowardOne ? DeltaTime : -DeltaTime) / EaseSeconds, 0.0f, 1.0f);
		}

		/**
		 * Where a motion stands at a share of its time: it starts and ends at rest.
		 */
		float Eased(const float Share)
		{
			return FMath::SmoothStep(0.0f, 1.0f, Share);
		}
	}

	void SFlashWarning::Construct(const FArguments& Arguments)
	{
		AreFlashesSoftened = Arguments._AreFlashesSoftened;
		OnSoftened = Arguments._OnSoftened;
		OnStart = Arguments._OnStart;
		bIsSettled = Arguments._IsSettled;
		Softness = AreFlashesSoftened.Get() ? 1.0f : 0.0f;
		Panel = BuildPanel();
		Focused = Control(Arguments._OpensOn);

		const TSharedRef<SOverlay> Layers = SNew(SOverlay);
		Layers->AddSlot()[SNew(SImage).Image(FCoreStyle::Get().GetBrush("GenericWhiteBox")).ColorAndOpacity(FLook::Get().Dim)];
		Layers->AddSlot().HAlign(HAlign_Center).VAlign(VAlign_Center)[SNew(SDPIScaler).DPIScale(this, &SFlashWarning::Scale)[Panel.ToSharedRef()]];
		ChildSlot[SNew(SBackgroundBlur).BlurStrength(BlurStrength).bApplyAlphaToBlur(true)[Layers]];

		SetCanTick(true);
		SetRenderOpacity(0.0f);
	}

	TSharedRef<SWidget> SFlashWarning::BuildPanel()
	{
		const FLook& Look = FLook::Get();
		const TSharedRef<STextBlock> Body = Written(Warning(), ETextSize::Text, Look.Quiet);
		Body->SetWrapTextAt(ContentWidth);
		Body->SetLineHeightPercentage(1.25f);

		const TSharedRef<SVerticalBox> Content = SNew(SVerticalBox);
		Stack(*Content, RingGap, SNew(SFlashCurve).FlashColor(Look.Ink).GlowColor(Look.Glow).Softness(this, &SFlashWarning::Across));
		Stack(*Content, 24.0f, Written(INVTEXT("This Show has flashing lights"), ETextSize::Headline, Look.Ink));
		Stack(*Content, 12.0f, Body);
		Stack(*Content, 28.0f - RingGap, Ringed(BuildChoice()), 0.0f);
		Stack(*Content, 16.0f - 2.0f * RingGap, Ringed(BuildStart()), 0.0f);

		return SNew(SBorder).BorderImage(&Look.Panel).Padding(PanelPadding - RingGap)[SNew(SBox).WidthOverride(ContentWidth + 2.0f * RingGap)[Content]];
	}

	TSharedRef<SWidget> SFlashWarning::BuildChoice()
	{
		const FLook& Look = FLook::Get();
		const TSharedRef<SVerticalBox> Words = SNew(SVerticalBox);
		Stack(*Words, 0.0f, Written(INVTEXT("Soften the flashes"), ETextSize::Text, Look.Ink), 0.0f);
		Stack(*Words, 4.0f, Written(INVTEXT("Strobes glow instead. Kept for next time."), ETextSize::Caption, Look.Quiet), 0.0f);

		const TSharedRef<SHorizontalBox> Row = SNew(SHorizontalBox);
		Row->AddSlot().FillWidth(1.0f).VAlign(VAlign_Center)[Words];
		Row->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(16.0f, 0.0f, 0.0f, 0.0f)[BuildSwitch()];

		/**
		 * The choice as the host has it, not as the last press left it.
		 */
		const auto Checked = [this]() {
			return AreFlashesSoftened.Get() ? ECheckBoxState::Checked : ECheckBoxState::Unchecked;
		};

		return SAssignNew(Choice, TPanelControl<SCheckBox>).Style(&Look.Choice).HAlign(HAlign_Fill).Padding(FMargin(20.0f, 16.0f)).IsChecked_Lambda(Checked).OnCheckStateChanged(this, &SFlashWarning::Choose)[Row];
	}

	TSharedRef<SWidget> SFlashWarning::BuildSwitch()
	{
		const FLook& Look = FLook::Get();

		/**
		 * The track, which takes the glow's colour as the knob crosses it.
		 */
		const auto TrackColor = [this, &Look]() {
			return FMath::Lerp(Look.Track, Look.Glow, Across());
		};

		/**
		 * The knob, which darkens as the track behind it brightens.
		 */
		const auto KnobColor = [this, &Look]() {
			return FMath::Lerp(Look.Ink, Look.OnBright, Across());
		};

		/**
		 * How far across the track the knob stands.
		 */
		const auto KnobPlace = [this]() {
			return FMargin(FMath::Lerp(KnobInset, SwitchWidth - KnobSize - KnobInset, Across()), 0.0f, 0.0f, 0.0f);
		};
		const TSharedRef<SWidget> Knob = SNew(SBox).WidthOverride(KnobSize).HeightOverride(KnobSize)[SNew(SImage).Image(&Look.Disc).ColorAndOpacity_Lambda(KnobColor)];

		const TSharedRef<SOverlay> Track = SNew(SOverlay);
		Track->AddSlot()[SNew(SImage).Image(&Look.Pill).ColorAndOpacity_Lambda(TrackColor)];
		Track->AddSlot().HAlign(HAlign_Left).VAlign(VAlign_Center).Padding(TAttribute<FMargin>::CreateLambda(KnobPlace))[Knob];

		return SNew(SBox).WidthOverride(SwitchWidth).HeightOverride(SwitchHeight)[Track];
	}

	TSharedRef<SWidget> SFlashWarning::BuildStart()
	{
		const FLook& Look = FLook::Get();

		/**
		 * Hands the press on to the host.
		 */
		const auto Press = [this]() {
			OnStart.ExecuteIfBound();

			return FReply::Handled();
		};

		return SAssignNew(Start, TPanelControl<SButton>).ButtonStyle(&Look.Start).HAlign(HAlign_Center).ContentPadding(FMargin(0.0f, 16.0f)).OnClicked_Lambda(Press)[Written(INVTEXT("Start the Show"), ETextSize::Text, Look.OnBright)];
	}

	void SFlashWarning::Choose(const ECheckBoxState State)
	{
		OnSoftened.ExecuteIfBound(State == ECheckBoxState::Checked);
	}

	float SFlashWarning::Across() const
	{
		return Eased(Softness);
	}

	float SFlashWarning::Scale() const
	{
		return PanelScale;
	}

	void SFlashWarning::Leave()
	{
		bIsLeaving = true;
		SetVisibility(EVisibility::HitTestInvisible);
	}

	bool SFlashWarning::HasLeft() const
	{
		return bIsLeaving && Presence <= 0.0f;
	}

	TSharedRef<SWidget> SFlashWarning::Control(const EFlashWarningControl Which) const
	{
		return (Which == EFlashWarningControl::Start ? Start : Choice).ToSharedRef();
	}

	FText SFlashWarning::Warning()
	{
		return FText::Format(INVTEXT("Strobes flash across the whole hall, up to {0} times a second. Flashing lights can set off seizures in people with photosensitive epilepsy."), FlashLimits::MostASecond);
	}

	double SFlashWarning::ScaleFor(const double WindowHeight, const double PixelsPerPoint, const double PanelHeight)
	{
		const double Designed = FMath::Max(PixelsPerPoint, WindowHeight / DesignLines);
		const double Fitting = WindowHeight / (PanelHeight + 2.0 * PanelMargin);

		return FMath::Min(Designed, Fitting);
	}

	void SFlashWarning::Tick(const FGeometry& AllottedGeometry, const double CurrentTime, const float DeltaTime)
	{
		SCompoundWidget::Tick(AllottedGeometry, CurrentTime, DeltaTime);

		const float Step = bIsSettled ? EaseSeconds : DeltaTime;
		Presence = Stepped(Presence, !bIsLeaving, Step);
		Softness = Stepped(Softness, AreFlashesSoftened.Get(), Step);
		SetRenderOpacity(Eased(Presence));
		Panel->SetRenderTransform(FSlateRenderTransform(FVector2f(0.0f, (1.0f - Eased(Presence)) * RiseFrom)));

		// The engine scales what lies over the game by the window's size alone, which would shrink the panel's text on
		// a small one.
		const TSharedPtr<SWindow> Window = FSlateApplication::Get().FindWidgetWindow(AsShared());
		const double Drawn = AllottedGeometry.Scale;
		const double WindowHeight = AllottedGeometry.GetLocalSize().Y * Drawn;

		if (Window && WindowHeight > 0.0)
		{
			PanelScale = static_cast<float>(ScaleFor(WindowHeight, Window->GetDPIScaleFactor(), Panel->GetDesiredSize().Y) / Drawn);
			KeepFocus();
		}
	}

	void SFlashWarning::KeepFocus()
	{
		if (bIsLeaving)
		{
			return;
		}

		for (const TSharedPtr<SWidget>& Other : {Start, Choice})
		{
			if (Other->HasAnyUserFocus().IsSet())
			{
				Focused = Other;

				return;
			}
		}

		FSlateApplication::Get().SetAllUserFocus(Focused.Pin(), EFocusCause::SetDirectly);
	}

	FNavigationReply SFlashWarning::OnNavigation(const FGeometry& /*MyGeometry*/, const FNavigationEvent& Event)
	{
		const EUINavigation Direction = Event.GetNavigationType();

		if (Direction == EUINavigation::Left || Direction == EUINavigation::Right)
		{
			return FNavigationReply::Stop();
		}

		// `Focused` is the last frame's, and two presses may come within one.
		return FNavigationReply::Explicit(Choice->HasAnyUserFocus().IsSet() ? Start : Choice);
	}

	FReply SFlashWarning::OnMouseButtonDown(const FGeometry& /*MyGeometry*/, const FPointerEvent& /*Event*/)
	{
		// Slate gives the focus to the widget behind unless the answer names one.
		const TSharedPtr<SWidget>& Held = Choice->HasAnyUserFocus().IsSet() ? Choice : Start;

		return FReply::Handled().SetUserFocus(Held.ToSharedRef(), EFocusCause::SetDirectly);
	}
}

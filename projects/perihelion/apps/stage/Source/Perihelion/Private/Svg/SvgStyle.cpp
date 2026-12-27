#include "Svg/SvgStyle.h"

#include "Svg/SvgColorText.h"
#include "Svg/SvgScanner.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The most dashes and gaps a pen has.
		 */
		constexpr int32 MostDashes = 64;

		/**
		 * The most characters of a gradient's name, which every element within the one that gives it holds too.
		 */
		constexpr int32 MostName = 256;

		/**
		 * The properties that say something of a drawing the panels show.
		 */
		constexpr const TCHAR* Taken[] = {TEXT("fill"), TEXT("fill-opacity"), TEXT("fill-rule"), TEXT("stroke"), TEXT("stroke-opacity"), TEXT("stroke-width"), TEXT("stroke-linecap"), TEXT("stroke-linejoin"), TEXT("stroke-miterlimit"), TEXT("stroke-dasharray"),
			TEXT("stroke-dashoffset"), TEXT("opacity"), TEXT("color"), TEXT("display"), TEXT("visibility"), TEXT("stop-color"), TEXT("stop-opacity")};

		/**
		 * Those that say something only of what a drawing here does not have, such as text: they are read past.
		 */
		constexpr const TCHAR* Idle[] = {TEXT("clip-rule"), TEXT("color-interpolation-filters"), TEXT("color-rendering"), TEXT("cursor"), TEXT("direction"), TEXT("dominant-baseline"), TEXT("enable-background"), TEXT("flood-color"), TEXT("flood-opacity"),
			TEXT("font"), TEXT("font-family"), TEXT("font-feature-settings"), TEXT("font-kerning"), TEXT("font-size"), TEXT("font-size-adjust"), TEXT("font-stretch"), TEXT("font-style"), TEXT("font-variant"), TEXT("font-variant-alternates"),
			TEXT("font-variant-caps"), TEXT("font-variant-east-asian"), TEXT("font-variant-ligatures"), TEXT("font-variant-numeric"), TEXT("font-variant-position"), TEXT("font-variation-settings"), TEXT("font-weight"), TEXT("glyph-orientation-vertical"),
			TEXT("image-rendering"), TEXT("inline-size"), TEXT("isolation"), TEXT("kerning"), TEXT("letter-spacing"), TEXT("lighting-color"), TEXT("line-height"), TEXT("overflow"), TEXT("pointer-events"), TEXT("shape-margin"), TEXT("shape-padding"),
			TEXT("shape-rendering"), TEXT("solid-color"), TEXT("solid-opacity"), TEXT("text-align"), TEXT("text-anchor"), TEXT("text-decoration"), TEXT("text-decoration-color"), TEXT("text-decoration-line"), TEXT("text-decoration-style"), TEXT("text-indent"),
			TEXT("text-orientation"), TEXT("text-overflow"), TEXT("text-rendering"), TEXT("text-transform"), TEXT("unicode-bidi"), TEXT("white-space"), TEXT("word-spacing"), TEXT("writing-mode")};

		/**
		 * A property a drawing may have only where it changes nothing.
		 */
		struct FRefused
		{
			/**
			 * The property.
			 */
			const TCHAR* Property;

			/**
			 * The value that changes nothing.
			 */
			const TCHAR* Harmless;

			/**
			 * What is wrong with any other, and what to do about it.
			 */
			const TCHAR* Reason;
		};

		/**
		 * All of those.
		 */
		constexpr FRefused Refused[] = {
			{TEXT("clip-path"), TEXT("none"), TEXT("clip-path is not taken; cut the shapes themselves, or remove a clip that cuts nothing.")},
			{TEXT("mask"), TEXT("none"), TEXT("mask is not taken; cut the shapes themselves, or use a layer with the blend Mask.")},
			{TEXT("filter"), TEXT("none"), TEXT("filter is not taken; use the layer's glow or one of its effects.")},
			{TEXT("mix-blend-mode"), TEXT("normal"), TEXT("mix-blend-mode is not taken; put the shapes into a drawing and a layer of their own and use the layer's blend.")},
			{TEXT("marker"), TEXT("none"), TEXT("marker is not taken; draw the arrowheads as shapes.")},
			{TEXT("marker-start"), TEXT("none"), TEXT("marker-start is not taken; draw the arrowheads as shapes.")},
			{TEXT("marker-mid"), TEXT("none"), TEXT("marker-mid is not taken; draw the arrowheads as shapes.")},
			{TEXT("marker-end"), TEXT("none"), TEXT("marker-end is not taken; draw the arrowheads as shapes.")},
			{TEXT("vector-effect"), TEXT("none"), TEXT("vector-effect is not taken; give the line the width it should have, or use the layer's outline.")},
			{TEXT("paint-order"), TEXT("normal"), TEXT("paint-order is not taken; draw the line as a shape of its own beneath the filled one.")},
			{TEXT("color-interpolation"), TEXT("srgb"), TEXT("color-interpolation is taken only as sRGB; remove it.")},
			{TEXT("transform"), TEXT("none"), TEXT("transform is taken as an attribute alone; move it out of the style and onto a g.")},
			{TEXT("animation"), TEXT("none"), TEXT("animation is not taken; use a phaser on the layer.")},
			{TEXT("transition"), TEXT("none"), TEXT("transition is not taken; use the layer's fade.")},
		};

		/**
		 * Whether a list of properties holds one.
		 */
		bool Holds(const TConstArrayView<const TCHAR*> List, const FString& Property)
		{
			for (const TCHAR* const Own : List)
			{
				if (Property.Equals(Own))
				{
					return true;
				}
			}

			return false;
		}

		/**
		 * A property without the letters in front that make it one browser's own, by which others take it too.
		 */
		FStringView PlainOf(const FStringView Property)
		{
			for (const TCHAR* const Prefix : {TEXT("-webkit-"), TEXT("-khtml-"), TEXT("-moz-"), TEXT("-ms-"), TEXT("-o-")})
			{
				if (Property.StartsWith(Prefix))
				{
					return Property.Mid(FStringView(Prefix).Len());
				}
			}

			return Property;
		}

		/**
		 * What refuses a property, by its own name or as a part of another, such as `mask-image` of `mask`. Null for
		 * one that is not refused so.
		 */
		const FRefused* RefusalOf(const FStringView Property)
		{
			const FRefused* Whole = nullptr;

			for (const FRefused& Own : Refused)
			{
				const FStringView Name(Own.Property);

				if (Property.Equals(Name))
				{
					return &Own;
				}

				if (Property.StartsWith(Name) && Property[Name.Len()] == TEXT('-'))
				{
					Whole = &Own;
				}
			}

			return Whole;
		}

		/**
		 * A property that takes one of its words.
		 */
		FSvgReason Unknown(const FSvgDeclaration& Declaration, const TCHAR* const Expected)
		{
			return FSvgReason(TEXT("its ")) + Declaration.Property + TEXT(" is \"") + Declaration.Value + TEXT("\"; it takes ") + Expected + TEXT(".");
		}

		/**
		 * Reads a `fill` or a `stroke`. Unset where it is none.
		 */
		TOptional<FSvgPaintText> PaintOf(const FStringView Text)
		{
			const FString Small = SmallOf(Text);

			if (Small.Equals(TEXT("none")))
			{
				return FSvgPaintText();
			}

			if (Small.Equals(TEXT("currentcolor")))
			{
				return FSvgPaintText{.bIsCurrent = true};
			}

			FSvgScanner Scanner(Text);

			if (!SmallOf(Scanner.Word()).Equals(TEXT("url")))
			{
				const TOptional<FSvgColor> Color = SvgColorText::ColorOf(Text);

				return Color.IsSet() ? FSvgPaintText{.Color = Color} : TOptional<FSvgPaintText>();
			}

			if (!Scanner.Skip(TEXT('(')))
			{
				return {};
			}

			FStringView Name = TrimmedOf(Scanner.Until(TEXT(')')));

			if (!Scanner.Skip(TEXT(')')))
			{
				return {};
			}

			if (Name.Len() >= 2 && (Name[0] == TEXT('"') || Name[0] == TEXT('\'')) && Name[Name.Len() - 1] == Name[0])
			{
				Name = Name.Mid(1, Name.Len() - 2);
			}

			if (Name.Len() < 2 || Name.Len() > MostName || Name[0] != TEXT('#'))
			{
				return {};
			}

			const FStringView Rest = TrimmedOf(Scanner.Until(TEXT('\0')));
			TOptional<FSvgPaintText> Paint = FSvgPaintText();

			if (!Rest.IsEmpty())
			{
				const FString Fallback = SmallOf(Rest);
				const bool bIsWord = Fallback.Equals(TEXT("none")) || Fallback.Equals(TEXT("currentcolor"));
				const TOptional<FSvgColor> Color = bIsWord ? TOptional<FSvgColor>() : SvgColorText::ColorOf(Rest);

				if (!bIsWord && !Color.IsSet())
				{
					return {};
				}

				Paint = FSvgPaintText{.Color = Color, .bIsCurrent = Fallback.Equals(TEXT("currentcolor")), .bHasFallback = true};
			}

			Paint.GetValue().Gradient = FString(Name.Mid(1));

			return Paint;
		}

		/**
		 * Reads a pen's dashes, none for `none` and for a pattern without a length. Unset where they are none.
		 */
		TOptional<TArray<double>> DashesOf(const FStringView Text, const double Diagonal)
		{
			TArray<double> Dashes;

			if (SmallOf(Text).Equals(TEXT("none")))
			{
				return Dashes;
			}

			double Sum = 0.0;
			int32 Next = 0;

			while (Next < Text.Len())
			{
				const int32 First = Next;

				while (Next < Text.Len() && Text[Next] != TEXT(',') && !IsSpace(Text[Next]))
				{
					++Next;
				}

				if (Next > First)
				{
					const TOptional<double> Dash = LengthOf(Text.Mid(First, Next - First), Diagonal);

					if (!Dash.IsSet() || Dash.GetValue() < 0.0 || Dashes.Num() >= MostDashes)
					{
						return {};
					}

					Dashes.Add(Dash.GetValue());
					Sum += Dash.GetValue();
				}

				++Next;
			}

			if (Sum <= 0.0)
			{
				Dashes.Reset();
			}

			return Dashes;
		}

		/**
		 * Puts what a declaration was read as into a style, or what stands round it where it says `inherit`. Gives what
		 * is wrong with it.
		 */
		template <typename TValue> TOptional<FSvgReason> Settle(TValue& Into, const TValue& Around, const TOptional<TValue>& Read, const FSvgDeclaration& Declaration, const TCHAR* const Expected)
		{
			const bool bIsInherited = SmallOf(Declaration.Value).Equals(TEXT("inherit"));

			if (!bIsInherited && !Read.IsSet())
			{
				return Unknown(Declaration, Expected);
			}

			Into = bIsInherited ? Around : Read.GetValue();

			return {};
		}

		/**
		 * One of the words a property takes.
		 */
		template <typename TValue> struct TWord
		{
			/**
			 * The word.
			 */
			const TCHAR* Text;

			/**
			 * What it says.
			 */
			TValue Means;
		};

		/**
		 * How a line may end.
		 */
		constexpr TWord<ESvgCap> Caps[] = {{TEXT("butt"), ESvgCap::Butt}, {TEXT("round"), ESvgCap::Round}, {TEXT("square"), ESvgCap::Square}};

		/**
		 * How its corners may look.
		 */
		constexpr TWord<ESvgJoin> Joins[] = {{TEXT("miter"), ESvgJoin::Miter}, {TEXT("round"), ESvgJoin::Round}, {TEXT("bevel"), ESvgJoin::Bevel}};

		/**
		 * Whether a fill counts windings as odd and even.
		 */
		constexpr TWord<bool> FillRules[] = {{TEXT("nonzero"), false}, {TEXT("evenodd"), true}};

		/**
		 * Whether an element is not seen.
		 */
		constexpr TWord<bool> Visibilities[] = {{TEXT("visible"), false}, {TEXT("hidden"), true}, {TEXT("collapse"), true}};

		/**
		 * What a word says. Unset where it is none of a property's.
		 */
		template <typename TValue, int32 Count> TOptional<TValue> MeantBy(const TWord<TValue> (&Words)[Count], const FString& Text)
		{
			for (const TWord<TValue>& Word : Words)
			{
				if (Text.Equals(Word.Text))
				{
					return Word.Means;
				}
			}

			return {};
		}

		/**
		 * A number that is not below another. Unset where it is.
		 */
		TOptional<double> AtLeast(const TOptional<double>& Number, const double Least)
		{
			return Number.IsSet() && Number.GetValue() >= Least ? Number : TOptional<double>();
		}

		/**
		 * Reads a paint into a style. Gives what is wrong with it.
		 */
		TOptional<FSvgReason> TakePaint(FSvgPaintText& Into, const FSvgPaintText& Around, const FSvgDeclaration& Declaration)
		{
			return Settle(Into, Around, PaintOf(Declaration.Value), Declaration, TEXT("none, a colour (a name, #rrggbb, rgb() or hsl()) or a gradient of the drawing, url(#id)"));
		}

		/**
		 * Reads how much of something covers into a style. Gives what is wrong with it.
		 */
		TOptional<FSvgReason> TakeShare(double& Into, const double Around, const FSvgDeclaration& Declaration)
		{
			const TOptional<double> Share = ShareOf(Declaration.Value);

			return Settle(Into, Around, Share.IsSet() ? FMath::Clamp(Share.GetValue(), 0.0, 1.0) : Share, Declaration, TEXT("a number from 0 to 1"));
		}

		/**
		 * Reads a property of the pen into a style. Gives what is wrong with it.
		 */
		TOptional<FSvgReason> TakePen(FSvgPen& Pen, const FSvgPen& Around, const FSvgDeclaration& Declaration, const double Diagonal)
		{
			const FString& Property = Declaration.Property;
			const FString Value = SmallOf(Declaration.Value);

			if (Property.Equals(TEXT("stroke-width")))
			{
				return Settle(Pen.Width, Around.Width, AtLeast(LengthOf(Value, Diagonal), 0.0), Declaration, TEXT("a length"));
			}

			if (Property.Equals(TEXT("stroke-linecap")))
			{
				return Settle(Pen.Cap, Around.Cap, MeantBy(Caps, Value), Declaration, TEXT("butt, round or square"));
			}

			if (Property.Equals(TEXT("stroke-linejoin")))
			{
				return Settle(Pen.Join, Around.Join, MeantBy(Joins, Value), Declaration, TEXT("miter, round or bevel"));
			}

			if (Property.Equals(TEXT("stroke-miterlimit")))
			{
				return Settle(Pen.MiterLimit, Around.MiterLimit, AtLeast(ShareOf(Value), 1.0), Declaration, TEXT("a number from 1"));
			}

			if (Property.Equals(TEXT("stroke-dasharray")))
			{
				return Settle(Pen.Dashes, Around.Dashes, DashesOf(Value, Diagonal), Declaration, TEXT("none or up to 64 lengths"));
			}

			return Settle(Pen.DashOffset, Around.DashOffset, LengthOf(Value, Diagonal), Declaration, TEXT("a length"));
		}

		/**
		 * What is wrong with a property that a style does not take, given its value in small letters. Unset for one
		 * that changes nothing here.
		 */
		TOptional<FSvgReason> WrongWith(const FString& Property, const FString& Value)
		{
			if (Holds(Idle, Property))
			{
				return {};
			}

			const FString Plain(PlainOf(Property));

			if (Holds(Taken, Plain))
			{
				return FSvgReason(TEXT("its style has the property ")) + Property + TEXT(", which one browser alone reads; write it without its ") + Property.Left(Property.Len() - Plain.Len()) + TEXT(".");
			}

			const FRefused* const Own = RefusalOf(Plain);

			if (Own)
			{
				return Value.Equals(Own->Harmless) || Value.Equals(TEXT("auto")) ? TOptional<FSvgReason>() : FSvgReason(Own->Reason);
			}

			const bool bIsOfAnEditor = FStringView(Property).StartsWith(TEXT('-'));

			return bIsOfAnEditor ? TOptional<FSvgReason>() : FSvgReason(TEXT("its style has the property ")) + Property + TEXT(", which is not known here; remove it.");
		}
	}

	FSvgStyle FSvgStyle::Inherited() const
	{
		const FSvgStyle Fresh;
		FSvgStyle Style = *this;
		Style.bIsGone = Fresh.bIsGone;
		Style.Opacity = Fresh.Opacity;
		Style.StopColor = Fresh.StopColor;
		Style.StopOpacity = Fresh.StopOpacity;

		return Style;
	}

	TOptional<FSvgReason> FSvgStyle::Take(const FSvgDeclaration& Declaration, const FSvgStyle& Around, const double Diagonal)
	{
		const FString& Property = Declaration.Property;
		const FString Value = SmallOf(Declaration.Value);

		if (Property.Equals(TEXT("fill")))
		{
			return TakePaint(Fill, Around.Fill, Declaration);
		}

		if (Property.Equals(TEXT("stroke")))
		{
			return TakePaint(Stroke, Around.Stroke, Declaration);
		}

		if (Property.Equals(TEXT("fill-opacity")))
		{
			return TakeShare(FillOpacity, Around.FillOpacity, Declaration);
		}

		if (Property.Equals(TEXT("stroke-opacity")))
		{
			return TakeShare(StrokeOpacity, Around.StrokeOpacity, Declaration);
		}

		if (Property.Equals(TEXT("opacity")))
		{
			return TakeShare(Opacity, Around.Opacity, Declaration);
		}

		if (Property.Equals(TEXT("stop-opacity")))
		{
			return TakeShare(StopOpacity, Around.StopOpacity, Declaration);
		}

		if (Property.Equals(TEXT("stop-color")))
		{
			const TOptional<FSvgReason> Wrong = TakePaint(StopColor, Around.StopColor, Declaration);
			const bool bIsColor = StopColor.Gradient.IsEmpty() && (StopColor.Color.IsSet() || StopColor.bIsCurrent);

			return Wrong.IsSet() || bIsColor ? Wrong : Unknown(Declaration, TEXT("a colour"));
		}

		if (Property.Equals(TEXT("color")))
		{
			const TOptional<FSvgColor> Read = Value.Equals(TEXT("currentcolor")) ? Around.Color : SvgColorText::ColorOf(Value);

			return Settle(Color, Around.Color, Read, Declaration, TEXT("a colour"));
		}

		if (Property.Equals(TEXT("fill-rule")))
		{
			return Settle(bIsEvenOdd, Around.bIsEvenOdd, MeantBy(FillRules, Value), Declaration, TEXT("nonzero or evenodd"));
		}

		if (Property.Equals(TEXT("display")))
		{
			bIsGone = Value.Equals(TEXT("none"));

			return {};
		}

		if (Property.Equals(TEXT("visibility")))
		{
			return Settle(bIsHidden, Around.bIsHidden, MeantBy(Visibilities, Value), Declaration, TEXT("visible or hidden"));
		}

		if (Holds(Taken, Property))
		{
			return TakePen(Pen, Around.Pen, Declaration, Diagonal);
		}

		return WrongWith(Property, Value);
	}

	bool SvgStyle::IsProperty(const FString& Attribute)
	{
		if (Holds(Taken, Attribute) || Holds(Idle, Attribute))
		{
			return true;
		}

		for (const FRefused& Own : Refused)
		{
			if (Attribute.Equals(Own.Property))
			{
				return !Attribute.Equals(TEXT("transform"));
			}
		}

		return false;
	}
}

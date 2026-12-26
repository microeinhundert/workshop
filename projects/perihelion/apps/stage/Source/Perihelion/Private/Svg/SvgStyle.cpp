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
			{TEXT("transform"), TEXT("none"), TEXT("transform is taken as an attribute alone; move it out of the style.")},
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
		 * A property that takes one of its words.
		 */
		FString Unknown(const FSvgDeclaration& Declaration, const TCHAR* const Expected)
		{
			return FString(TEXT("its ")) + Declaration.Property + TEXT(" is \"") + FString(FStringView(Declaration.Value).Left(32)) + TEXT("\"; it takes ") + Expected + TEXT(".");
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

			if (Name.Len() < 2 || Name[0] != TEXT('#'))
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

				while (Next < Text.Len() && Text[Next] != TEXT(',') && Text[Next] != TEXT(' ') && Text[Next] != TEXT('\t') && Text[Next] != TEXT('\n') && Text[Next] != TEXT('\r'))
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
		 * Reads a paint into a style. Gives what is wrong with it.
		 */
		TOptional<FString> TakePaint(FSvgPaintText& Into, const FSvgPaintText& Around, const FSvgDeclaration& Declaration)
		{
			if (Declaration.Value.Equals(TEXT("inherit")))
			{
				Into = Around;

				return {};
			}

			TOptional<FSvgPaintText> Paint = PaintOf(Declaration.Value);

			if (!Paint.IsSet())
			{
				return Unknown(Declaration, TEXT("none, a colour (a name, #rrggbb, rgb() or hsl()) or a gradient of the drawing, url(#id)"));
			}

			Into = MoveTemp(Paint.GetValue());

			return {};
		}

		/**
		 * Reads a number into a style. Gives what is wrong with it.
		 */
		TOptional<FString> TakeShare(double& Into, const double Around, const FSvgDeclaration& Declaration)
		{
			if (Declaration.Value.Equals(TEXT("inherit")))
			{
				Into = Around;

				return {};
			}

			const TOptional<double> Share = ShareOf(Declaration.Value);

			if (!Share.IsSet())
			{
				return Unknown(Declaration, TEXT("a number from 0 to 1"));
			}

			Into = FMath::Clamp(Share.GetValue(), 0.0, 1.0);

			return {};
		}

		/**
		 * Reads a property of the pen into a style. Gives what is wrong with it.
		 */
		TOptional<FString> TakePen(FSvgPen& Pen, const FSvgPen& Around, const FSvgDeclaration& Declaration, const double Diagonal)
		{
			const FString& Property = Declaration.Property;
			const FString Value = SmallOf(Declaration.Value);
			const bool bIsInherited = Value.Equals(TEXT("inherit"));

			if (Property.Equals(TEXT("stroke-width")))
			{
				const TOptional<double> Width = bIsInherited ? Around.Width : LengthOf(Value, Diagonal);

				if (!Width.IsSet() || Width.GetValue() < 0.0)
				{
					return Unknown(Declaration, TEXT("a length"));
				}

				Pen.Width = Width.GetValue();
			}
			else if (Property.Equals(TEXT("stroke-linecap")))
			{
				if (!bIsInherited && !Value.Equals(TEXT("butt")) && !Value.Equals(TEXT("round")) && !Value.Equals(TEXT("square")))
				{
					return Unknown(Declaration, TEXT("butt, round or square"));
				}

				Pen.Cap = bIsInherited ? Around.Cap : (Value.Equals(TEXT("butt")) ? ESvgCap::Butt : (Value.Equals(TEXT("round")) ? ESvgCap::Round : ESvgCap::Square));
			}
			else if (Property.Equals(TEXT("stroke-linejoin")))
			{
				if (!bIsInherited && !Value.Equals(TEXT("miter")) && !Value.Equals(TEXT("round")) && !Value.Equals(TEXT("bevel")))
				{
					return Unknown(Declaration, TEXT("miter, round or bevel"));
				}

				Pen.Join = bIsInherited ? Around.Join : (Value.Equals(TEXT("miter")) ? ESvgJoin::Miter : (Value.Equals(TEXT("round")) ? ESvgJoin::Round : ESvgJoin::Bevel));
			}
			else if (Property.Equals(TEXT("stroke-miterlimit")))
			{
				const TOptional<double> Limit = bIsInherited ? Around.MiterLimit : ShareOf(Value);

				if (!Limit.IsSet() || Limit.GetValue() < 1.0)
				{
					return Unknown(Declaration, TEXT("a number from 1"));
				}

				Pen.MiterLimit = Limit.GetValue();
			}
			else if (Property.Equals(TEXT("stroke-dasharray")))
			{
				TOptional<TArray<double>> Dashes = bIsInherited ? Around.Dashes : DashesOf(Value, Diagonal);

				if (!Dashes.IsSet())
				{
					return Unknown(Declaration, TEXT("none or up to 64 lengths"));
				}

				Pen.Dashes = MoveTemp(Dashes.GetValue());
			}
			else
			{
				const TOptional<double> Offset = bIsInherited ? Around.DashOffset : LengthOf(Value, Diagonal);

				if (!Offset.IsSet())
				{
					return Unknown(Declaration, TEXT("a length"));
				}

				Pen.DashOffset = Offset.GetValue();
			}

			return {};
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

	TOptional<FString> FSvgStyle::Take(const FSvgDeclaration& Declaration, const FSvgStyle& Around, const double Diagonal)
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
			TOptional<FString> Wrong = TakePaint(StopColor, Around.StopColor, Declaration);
			const bool bIsColor = StopColor.Gradient.IsEmpty() && (StopColor.Color.IsSet() || StopColor.bIsCurrent);

			return Wrong.IsSet() || bIsColor ? Wrong : Unknown(Declaration, TEXT("a colour"));
		}

		if (Property.Equals(TEXT("color")))
		{
			const TOptional<FSvgColor> Read = Value.Equals(TEXT("inherit")) || Value.Equals(TEXT("currentcolor")) ? Around.Color : SvgColorText::ColorOf(Value);

			if (!Read.IsSet())
			{
				return Unknown(Declaration, TEXT("a colour"));
			}

			Color = Read.GetValue();

			return {};
		}

		if (Property.Equals(TEXT("fill-rule")))
		{
			if (!Value.Equals(TEXT("nonzero")) && !Value.Equals(TEXT("evenodd")) && !Value.Equals(TEXT("inherit")))
			{
				return Unknown(Declaration, TEXT("nonzero or evenodd"));
			}

			bIsEvenOdd = Value.Equals(TEXT("inherit")) ? Around.bIsEvenOdd : Value.Equals(TEXT("evenodd"));

			return {};
		}

		if (Property.Equals(TEXT("display")))
		{
			bIsGone = Value.Equals(TEXT("none"));

			return {};
		}

		if (Property.Equals(TEXT("visibility")))
		{
			if (!Value.Equals(TEXT("visible")) && !Value.Equals(TEXT("hidden")) && !Value.Equals(TEXT("collapse")) && !Value.Equals(TEXT("inherit")))
			{
				return Unknown(Declaration, TEXT("visible or hidden"));
			}

			bIsHidden = Value.Equals(TEXT("inherit")) ? Around.bIsHidden : !Value.Equals(TEXT("visible"));

			return {};
		}

		if (Holds(Taken, Property))
		{
			return TakePen(Pen, Around.Pen, Declaration, Diagonal);
		}

		for (const FRefused& Own : Refused)
		{
			if (Property.Equals(Own.Property))
			{
				return Value.Equals(Own.Harmless) || Value.Equals(TEXT("auto")) ? TOptional<FString>() : FString(Own.Reason);
			}
		}

		const FStringView Name(Property);
		const bool bIsOfAnEditor = Name.StartsWith(TEXT('-'));

		return bIsOfAnEditor || Holds(Idle, Property) ? TOptional<FString>() : FString(TEXT("its style has the property ")) + Property.Left(48) + TEXT(", which is not known here; remove it.");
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

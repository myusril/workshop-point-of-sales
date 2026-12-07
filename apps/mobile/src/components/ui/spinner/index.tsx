"use client";
import { ActivityIndicator, type ViewProps } from "react-native";
import React from "react";
import { tva } from "@gluestack-ui/utils/nativewind-utils";
import { styled } from "nativewind";

type SpinnerIndicatorProps = ViewProps & {
  className?: string;
  color?: string;
  focusable?: boolean;
  "aria-label"?: string;
};

const StyledActivityIndicator = styled(
  ActivityIndicator as unknown as React.ComponentType<SpinnerIndicatorProps>,
  { className: { target: "style", nativeStyleToProp: { color: true } } },
) as unknown as React.ComponentType<
  React.ComponentPropsWithoutRef<typeof ActivityIndicator> & {
    ref?: React.Ref<React.ComponentRef<typeof ActivityIndicator>>;
  }
>;
const spinnerStyle = tva({});

const Spinner = React.forwardRef<
  React.ComponentRef<typeof ActivityIndicator>,
  React.ComponentProps<typeof ActivityIndicator>
>(function Spinner(
  { className, color, focusable = false, "aria-label": ariaLabel = "loading", ...props },
  ref,
) {
  return (
    <StyledActivityIndicator
      ref={ref}
      focusable={focusable}
      aria-label={ariaLabel}
      {...props}
      color={color}
      className={spinnerStyle({ class: className })}
    />
  );
});

Spinner.displayName = "Spinner";

export { Spinner };

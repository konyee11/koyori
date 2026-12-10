"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { LoaderCircleIcon } from "lucide-react";
import { cloneElement, isValidElement, useId } from "react";
import type { SyntheticEvent } from "react";

const buttonVariants = cva(
    [
        // Layout
        "group/button inline-flex shrink-0 items-center justify-center gap-2",

        // Appearance
        "rounded-sm border border-transparent bg-clip-padding",

        // Typography
        "font-bold leading-(--leading-label) tracking-(--tracking-label) whitespace-nowrap select-none",

        // Focus
        "outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",

        // Disabled
        "disabled:pointer-events-none",
        "data-disabled:not-data-loading:bg-disabled-background",
        "data-disabled:not-data-loading:text-disabled-foreground",
        "data-disabled:not-data-loading:border-disabled-border",

        // Invalid
        "aria-invalid:border-destructive dark:aria-invalid:border-destructive/50",
        "aria-invalid:not-focus-visible:ring-3 aria-invalid:not-focus-visible:ring-destructive/20",
        "dark:aria-invalid:not-focus-visible:ring-destructive/40",

        // Motion
        "motion-safe:transition-[background-color,color,border-color,box-shadow,scale]",
        "motion-safe:duration-(--motion-fast)",
        "motion-safe:ease-(--ease-move)",
        "motion-safe:not-data-disabled:active:scale-[0.98]",

        // Icon
        "[&_svg]:pointer-events-none [&_svg]:shrink-0",
    ],
    {
        variants: {
            variant: {
                // 外観の定義
                default: [
                    "bg-primary text-primary-foreground",
                    "not-data-disabled:hover:bg-primary-hover",
                    "not-data-disabled:active:bg-primary-pressed",
                ],
                outline: [
                    "border-border bg-background text-foreground",
                    "not-data-disabled:hover:bg-muted not-data-disabled:active:bg-muted",
                ],
                ghost: [
                    "bg-transparent text-foreground",
                    "not-data-disabled:hover:bg-muted not-data-disabled:active:bg-muted",
                ],
                destructive: [
                    "bg-destructive text-destructive-foreground",
                    "not-data-disabled:hover:bg-destructive-hover not-data-disabled:active:bg-destructive-pressed",
                ],
                "destructive-ghost": [
                    "bg-transparent text-destructive",
                    "not-data-disabled:hover:bg-error-background not-data-disabled:active:bg-error-background",
                ],
            },
            size: {
                // サイズの定義
                default: [
                    "min-h-11 px-5 py-1 text-(length:--text-small) [&_svg:not([class*='size-'])]:size-4.5",
                ],
                sm: [
                    "min-h-9 min-w-11 px-3 py-1 text-(length:--text-small) [&_svg:not([class*='size-'])]:size-4",
                    // The margins reserve the space used by the hit area outside the border.
                    "relative my-1 before:absolute before:-inset-x-px before:-inset-y-[calc(var(--spacing)+1px)]",
                ],
                lg: [
                    "min-h-13 px-6 py-1 text-(length:--text-body) [&_svg:not([class*='size-'])]:size-5",
                ],
                icon: ["size-11 [&_svg:not([class*='size-'])]:size-5"],
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    },
);

type ButtonProps = ButtonPrimitive.Props &
    VariantProps<typeof buttonVariants> & {
        loading?: boolean;
        loadingLabel?: string;
    };

function Button({
    className,
    variant = "default",
    size = "default",
    loading,
    loadingLabel,
    disabled = false,
    focusableWhenDisabled = false,
    "aria-busy": ariaBusy,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "aria-describedby": ariaDescribedBy,
    onClickCapture,
    onKeyDownCapture,
    onKeyUpCapture,
    children,
    render,
    ...props
}: ButtonProps) {
    const labelId = useId();
    const pendingId = `${labelId}-pending`;
    const hasLoadingState = loading !== undefined || loadingLabel !== undefined;
    const iconOnly = size === "icon";
    const replaceContent = iconOnly || Boolean(loadingLabel);
    const showSpinnerBesideLabel = loading && !replaceContent;
    const renderElement = isValidElement<ButtonPrimitive.Props>(render) ? render : undefined;
    const hasRenderChildren = renderElement && Object.hasOwn(renderElement.props, "children");
    const idleContent = hasRenderChildren ? renderElement.props.children : children;
    const layer = "col-start-1 row-start-1 inline-flex items-center justify-center gap-2";
    const spin = "motion-safe:group-data-loading/button:animate-spin";

    const content = hasLoadingState ? (
        <span className="relative inline-grid items-center">
            <span
                id={labelId}
                className={cn(
                    layer,
                    loading && replaceContent && "invisible",
                    showSpinnerBesideLabel && (size === "sm" ? "translate-x-2" : "translate-x-3"),
                )}
            >
                {idleContent}
            </span>
            {/* With the original label, fit the spinner in the existing horizontal padding. */}
            {showSpinnerBesideLabel && (
                <LoaderCircleIcon
                    aria-hidden="true"
                    className={cn(
                        "absolute top-1/2 -translate-y-1/2",
                        size === "sm" ? "-left-2 size-3" : "-left-3 size-4",
                        spin,
                    )}
                />
            )}
            {replaceContent && (
                <span className={cn(layer, !loading && "invisible")}>
                    <LoaderCircleIcon aria-hidden="true" className={cn("size-4", spin)} />
                    {loadingLabel && (
                        <span id={pendingId} className={iconOnly ? "sr-only" : undefined}>
                            {loadingLabel}
                        </span>
                    )}
                </span>
            )}
            {!loadingLabel && loading && (
                <span id={pendingId} className="sr-only">
                    処理中
                </span>
            )}
        </span>
    ) : (
        children
    );

    const explicitName = Boolean(
        (renderElement?.props["aria-label"] ?? ariaLabel) ||
        (renderElement?.props["aria-labelledby"] ?? ariaLabelledBy),
    );
    const computedLabel = loading
        ? loadingLabel
            ? pendingId
            : `${labelId} ${pendingId}`
        : labelId;
    const description = renderElement?.props["aria-describedby"] ?? ariaDescribedBy;
    const pendingDescription =
        loading && explicitName ? [description, pendingId].filter(Boolean).join(" ") : undefined;
    const renderProps = {
        ...(hasLoadingState && hasRenderChildren ? { children: content } : {}),
        ...(pendingDescription ? { "aria-describedby": pendingDescription } : {}),
        // Base UI invokes the render element's handlers before the Button's handlers.
        ...(loading && renderElement
            ? {
                  onClickCapture: undefined,
                  onKeyDownCapture: guardActivationKey(renderElement.props.onKeyDownCapture),
                  onKeyUpCapture: guardActivationKey(renderElement.props.onKeyUpCapture),
              }
            : {}),
    };
    const classes = buttonVariants({ variant, size });

    function preventActivation(event: SyntheticEvent) {
        event.preventDefault();
        event.stopPropagation();
    }

    function guardActivationKey(
        handler: ButtonProps["onKeyDownCapture"],
    ): ButtonProps["onKeyDownCapture"] {
        if (!loading) return handler;

        return (event) => {
            if (event.key === "Enter" || event.key === " ") {
                preventActivation(event);
                return;
            }
            handler?.(event);
        };
    }

    return (
        <ButtonPrimitive
            {...props}
            render={
                renderElement &&
                ((hasLoadingState && hasRenderChildren) || pendingDescription || loading)
                    ? cloneElement(renderElement, renderProps)
                    : render
            }
            data-slot="button"
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
            disabled={disabled || loading}
            focusableWhenDisabled={loading || focusableWhenDisabled}
            aria-busy={loading ? true : ariaBusy}
            aria-label={ariaLabel}
            aria-labelledby={hasLoadingState && !explicitName ? computedLabel : ariaLabelledBy}
            aria-describedby={pendingDescription ?? ariaDescribedBy}
            data-loading={loading ? "" : undefined}
            onClickCapture={loading ? preventActivation : onClickCapture}
            onKeyDownCapture={guardActivationKey(onKeyDownCapture)}
            onKeyUpCapture={guardActivationKey(onKeyUpCapture)}
        >
            {content}
        </ButtonPrimitive>
    );
}

export { Button, buttonVariants };

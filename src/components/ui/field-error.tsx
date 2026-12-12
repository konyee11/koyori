"use client";

import { Field } from "@base-ui/react/field";
import { cn } from "cn";
import type { ComponentProps } from "react";

function FieldError({ className, ...props }: ComponentProps<typeof Field.Error>) {
    const classes =
        "mt-1 min-w-0 wrap-anywhere whitespace-normal text-(length:--text-small) leading-(--leading-body) tracking-(--tracking-body) text-error";

    return (
        <Field.Error
            {...props}
            data-slot="field-error"
            className={
                typeof className === "function"
                    ? (state) => cn(classes, className(state))
                    : cn(classes, className)
            }
        />
    );
}

export { FieldError };

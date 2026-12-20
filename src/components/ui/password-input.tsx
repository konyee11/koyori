"use client";

import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { type ComponentProps, type ReactElement, useState } from "react";

import { Button } from "./button";
import { Input } from "./input";

type PasswordInputProps = Omit<
    ComponentProps<typeof Input>,
    "type" | "spellCheck" | "autoCorrect" | "autoCapitalize"
>;

type InputRender = Exclude<NonNullable<PasswordInputProps["render"]>, ReactElement>;

function PasswordInputControl({
    inputProps,
    state,
    render,
}: {
    inputProps: Parameters<InputRender>[0];
    state: Parameters<InputRender>[1];
    render: PasswordInputProps["render"];
}) {
    return useRender({
        defaultTagName: "input",
        props: { ...inputProps, className: cn(inputProps.className, "pr-13") },
        render: typeof render === "function" ? (props) => render(props, state) : render,
    });
}

function PasswordInput({ render, ...props }: PasswordInputProps) {
    const [visible, setVisible] = useState(false);

    return (
        <Input
            {...props}
            type={visible ? "text" : "password"}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="none"
            render={(inputProps, state) => (
                <div className="relative flex min-w-0 items-center">
                    <PasswordInputControl inputProps={inputProps} state={state} render={render} />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-px"
                        disabled={state.disabled}
                        aria-label={visible ? "パスワードを隠す" : "パスワードを表示"}
                        onClick={() => setVisible((current) => !current)}
                    >
                        {visible ? (
                            <EyeOffIcon aria-hidden="true" />
                        ) : (
                            <EyeIcon aria-hidden="true" />
                        )}
                    </Button>
                </div>
            )}
        />
    );
}

export { PasswordInput };

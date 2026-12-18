import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import LoginPage from "./login/page";
import SignupPage from "./signup/page";

const { signIn, signUp, push } = vi.hoisted(() => ({
    signIn: vi.fn(),
    signUp: vi.fn(),
    push: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
    authClient: { signIn: { email: signIn }, signUp: { email: signUp } },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
    sessionStorage.clear();
});

const email = "reader@example.com";
const password = "test01".repeat(2);

function fillForm() {
    const name = screen.queryByLabelText("ユーザー名");
    if (name) fireEvent.change(name, { target: { value: " 読者 " } });
    fireEvent.change(screen.getByLabelText("メールアドレス"), { target: { value: email } });
    fireEvent.change(screen.getByLabelText("パスワード"), { target: { value: password } });
}

describe.each([
    {
        title: "ログイン",
        Page: LoginPage,
        submit: "ログイン",
        request: signIn,
        pending: "ログイン中...",
    },
    {
        title: "新規登録",
        Page: SignupPage,
        submit: "新規登録する",
        request: signUp,
        pending: "登録中...",
    },
])("$title", ({ Page, submit, request, pending }) => {
    it("入力エラーを各欄の説明として関連付け、送信しない", async () => {
        const user = userEvent.setup();
        render(<Page />);
        await user.click(screen.getByRole("button", { name: submit }));
        const input = screen.getByLabelText("パスワード");
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription(
            Page === LoginPage
                ? "パスワードを入力してください"
                : "パスワードは12〜128文字で入力してください",
        );
        expect(screen.getByLabelText("メールアドレス")).toHaveAccessibleDescription(
            "メールアドレスの形式が正しくありません",
        );
        if (Page === SignupPage) {
            expect(screen.getByLabelText("ユーザー名")).toHaveAccessibleDescription(
                "ユーザー名は2〜30文字で入力してください",
            );
        }
        fillForm();
        expect(input).not.toHaveAccessibleDescription();
        expect(request).not.toHaveBeenCalled();
    });

    it("キーボードで表示を切り替え、送信中と成功後は再送信できない", async () => {
        const user = userEvent.setup();
        const result = Promise.withResolvers<{ error: null }>();
        request.mockReturnValue(result.promise);
        const replace = vi.fn();
        render(<Page />);
        fillForm();
        const input = screen.getByLabelText<HTMLInputElement>("パスワード");
        expect(input).toHaveAttribute("type", "password");
        expect(input).toHaveAttribute(
            "autocomplete",
            Page === LoginPage ? "current-password" : "new-password",
        );
        await user.click(input);
        await user.tab();
        expect(screen.getByRole("button", { name: "パスワードを表示" })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(input).toHaveAttribute("type", "text");
        await user.keyboard(" ");
        expect(input).toHaveAttribute("type", "password");
        expect(request).not.toHaveBeenCalled();
        await user.tab();
        await user.keyboard("{Enter}");
        const button = screen.getByRole("button", { name: pending });
        expect(button).toHaveAttribute("aria-busy", "true");
        expect(input).toBeDisabled();
        expect(screen.getByLabelText("メールアドレス")).toBeDisabled();
        expect(screen.getByRole("button", { name: "パスワードを表示" })).toBeDisabled();
        await user.keyboard("{Enter}");
        fireEvent.submit(input.form!);
        expect(request).toHaveBeenCalledTimes(1);
        if (Page === LoginPage) {
            vi.stubGlobal("window", Object.create(window, { location: { value: { replace } } }));
        }
        await act(async () => result.resolve({ error: null }));
        expect(screen.getByRole("status")).toBeVisible();
        expect(button).toBeDisabled();
        expect(input).toHaveValue("");
        fireEvent.submit(input.form!);
        expect(request).toHaveBeenCalledTimes(1);
        if (Page === LoginPage) {
            expect(signIn).toHaveBeenCalledWith({ email, password });
            expect(replace).toHaveBeenCalledWith("/onboarding");
        } else {
            expect(signUp).toHaveBeenCalledWith({
                name: "読者",
                email,
                password,
                callbackURL: "/verify-email/success",
            });
            expect(sessionStorage.getItem("koyori:signup-email")).toBe(email);
            expect(push).toHaveBeenCalledWith("/verify-email");
            expect(
                within(screen.getByRole("status")).getByRole("link", {
                    name: "メール認証の案内画面",
                }),
            ).toHaveAttribute("href", "/verify-email");
        }
    });
});

it.each([
    [401, "メールアドレスまたはパスワードが正しくありません。"],
    [403, "メールアドレスの認証が必要です。"],
    [429, "短時間に操作が集中しました。"],
    [500, "サーバーに接続できませんでした。"],
    [0, "サーバーに接続できませんでした。"],
    [null, "通信エラーが発生しました。"],
] as const)("ログイン失敗時に案内を出しパスワードだけ消去する (%s)", async (status, message) => {
    if (status === null) signIn.mockRejectedValue(new Error());
    else
        signIn.mockResolvedValue({
            error: { status, code: status === 403 ? "EMAIL_NOT_VERIFIED" : undefined },
        });
    render(<LoginPage />);
    fillForm();
    const button = screen.getByRole("button", { name: "ログイン" });
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("メールアドレス")).toHaveValue(email);
    expect(screen.getByLabelText("パスワード")).toHaveValue("");
    expect(button).toBeEnabled();
    const resend = screen.queryByRole("link", { name: "認証メールを再送する" });
    if (status === 403) expect(resend).toHaveAttribute("href", "/verify-email");
    else expect(resend).toBeNull();
});

it.each([
    [400, "登録を完了できませんでした。"],
    [429, "操作回数が上限に達しました。"],
    [null, "通信エラーが発生しました。登録状況を確認してください。"],
] as const)("登録失敗時に遷移せず再試行できる (%s)", async (status, message) => {
    if (status === null) signUp.mockRejectedValue(new Error());
    else signUp.mockResolvedValue({ error: { status } });
    render(<SignupPage />);
    fillForm();
    const button = screen.getByRole("button", { name: "新規登録する" });
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(button).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
});

it("登録後の自動遷移が失敗しても成功案内と手動リンクを残し、再送信を防ぐ", async () => {
    signUp.mockResolvedValue({ error: null });
    push.mockImplementationOnce(() => {
        throw new Error("Navigation failed");
    });
    render(<SignupPage />);
    fillForm();
    const button = screen.getByRole("button", { name: "新規登録する" });
    fireEvent.click(button);

    const notice = await screen.findByRole("status");
    expect(push).toHaveBeenCalledWith("/verify-email");
    expect(notice).toHaveTextContent("登録を受け付けました。");
    expect(within(notice).getByRole("link", { name: "メール認証の案内画面" })).toHaveAttribute(
        "href",
        "/verify-email",
    );
    expect(screen.getByLabelText("パスワード")).toHaveValue("");
    expect(button).toBeDisabled();
    fireEvent.submit(button.closest("form")!);
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

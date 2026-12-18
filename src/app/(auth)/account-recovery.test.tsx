import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import ForgotPasswordPage from "./forgot-password/page";
import ResetPasswordPage from "./reset-password/page";
import ResetPasswordSuccessPage from "./reset-password/success/page";
import VerifyEmailPage from "./verify-email/page";
import VerifyEmailResultPage from "./verify-email/success/page";

const { resend, requestReset, reset } = vi.hoisted(() => ({
    resend: vi.fn(),
    requestReset: vi.fn(),
    reset: vi.fn(),
}));
const params = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => params }));
vi.mock("@/lib/auth-client", () => ({
    authClient: {
        sendVerificationEmail: resend,
        requestPasswordReset: requestReset,
        resetPassword: reset,
    },
}));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
    sessionStorage.clear();
    params.delete("token");
    params.delete("error");
});

const email = "reader@example.com";
const password = "test01".repeat(2);
const token = "dummy-reset-token";

describe.each([
    {
        title: "認証メール再送",
        Page: VerifyEmailPage,
        request: resend,
        label: "送信先メールアドレス",
        submit: "認証メールを再送する",
        invalid: "正しいメールアドレスを入力してください。",
        limit: "送信回数の上限に達しました。",
        failure: "再送処理に失敗しました。",
    },
    {
        title: "再設定メール申請",
        Page: ForgotPasswordPage,
        request: requestReset,
        label: "メールアドレス",
        submit: "再設定メールを送信する",
        invalid: "メールアドレスの形式が正しくありません。",
        limit: "短時間に操作が集中しました。",
        failure: "申請を受け付けられませんでした。",
    },
    {
        title: "パスワード変更",
        Page: ResetPasswordPage,
        request: reset,
        label: "新しいパスワード",
        submit: "パスワードを変更する",
        invalid: "パスワードは12〜128文字で入力してください。",
        limit: "操作回数が上限に達しました。",
        failure: "パスワードを変更できませんでした。",
    },
])("$title", ({ Page, request, label, submit, invalid, limit, failure }) => {
    function setup() {
        if (Page === ResetPasswordPage) params.set("token", token);
        render(<Page />);
        const input = screen.getByLabelText<HTMLInputElement>(label);
        const button = screen.getByRole("button", { name: submit });
        return { input, button };
    }

    it("入力エラーを該当欄に関連付け、修正すると解除する", () => {
        const { input, button } = setup();
        fireEvent.change(input, { target: { value: "invalid" } });
        fireEvent.click(button);
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveAccessibleDescription(invalid);
        expect(request).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: request === reset ? password : email } });
        expect(input).not.toHaveAccessibleDescription();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it.each([429, 500, null])("失敗時に案内して再試行できる (%s)", async (status) => {
        if (status === null) request.mockRejectedValue(new Error("offline"));
        else request.mockResolvedValue({ error: { status } });
        const { input, button } = setup();
        const value = request === reset ? password : email;
        fireEvent.change(input, { target: { value } });
        fireEvent.click(button);
        const alert = await screen.findByRole("alert");
        const message =
            status === null && request !== resend ? "通信エラーが発生しました。" : failure;
        expect(alert).toHaveTextContent(status === 429 ? limit : message);
        expect(input).toBeEnabled();
        expect(input).toHaveValue(value);
        expect(button).toBeEnabled();
        expect(screen.getByRole("link", { name: "ログイン画面へ戻る" })).toHaveAttribute(
            "href",
            "/login",
        );
    });

    it("送信中の編集と二重送信を防ぐ", async () => {
        const pending = Promise.withResolvers<{ error: { status: number } }>();
        request.mockReturnValueOnce(pending.promise);
        const { input, button } = setup();
        fireEvent.change(input, { target: { value: request === reset ? password : email } });
        fireEvent.click(button);
        expect(input).toBeDisabled();
        expect(button).toHaveAttribute("aria-busy", "true");
        expect(button).toHaveAccessibleName(request === reset ? "変更中..." : "送信中...");
        if (request === reset)
            expect(screen.getByRole("button", { name: "パスワードを表示" })).toBeDisabled();
        fireEvent.submit(input.form!);
        expect(request).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve({ error: { status: 429 } }));
        expect(button).not.toHaveAttribute("aria-busy", "true");
    });
});

it("登録時の宛先を復元し、明示操作でのみ再送を受け付ける", async () => {
    sessionStorage.setItem("koyori:signup-email", email);
    resend.mockResolvedValue({ error: null });
    render(<VerifyEmailPage />);
    const input = screen.getByLabelText("送信先メールアドレス");
    expect(input).toHaveValue(email);
    expect(resend).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: "認証メールを再送する" }));
    expect(resend).toHaveBeenCalledWith({ email, callbackURL: "/verify-email/success" });
    expect(await screen.findByRole("status")).toHaveTextContent("対象のアカウントがある場合は");
    expect(input).toHaveValue(email);
    fireEvent.change(input, { target: { value: "other@example.com" } });
    expect(screen.queryByRole("status")).toBeNull();
});

it("認証結果への直接アクセスで認証済みと断定せずログインへ案内する", async () => {
    render(await VerifyEmailResultPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("heading")).toHaveTextContent("メール認証の確認");
    expect(screen.getByRole("link", { name: "ログインする" })).toHaveAttribute("href", "/login");
    expect(resend).not.toHaveBeenCalled();
});

it("無効な認証リンクでは内部エラーを表示せず、再送画面へのリンクを示す", async () => {
    render(
        await VerifyEmailResultPage({ searchParams: Promise.resolve({ error: "internal-error" }) }),
    );
    expect(screen.getByText(/この認証リンクは利用できません/)).toBeVisible();
    expect(document.body).not.toHaveTextContent("internal-error");
    expect(screen.getByRole("link", { name: "認証メールを再送する" })).toHaveAttribute(
        "href",
        "/verify-email",
    );
    expect(resend).not.toHaveBeenCalled();
});

it("再設定申請は登録有無を明かさず同じ画面で案内し、再申請で入力を消す", async () => {
    const user = userEvent.setup();
    requestReset.mockResolvedValue({ error: null });
    render(<ForgotPasswordPage />);
    await user.type(screen.getByLabelText("メールアドレス"), email);
    await user.keyboard("{Enter}");
    expect(requestReset).toHaveBeenCalledWith({
        email,
        redirectTo: window.location.origin + "/reset-password",
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
        "登録されているメールアドレスの場合",
    );
    await user.click(screen.getByRole("button", { name: /再申請する/ }));
    expect(screen.getByLabelText("メールアドレス")).toHaveValue("");
    expect(requestReset).toHaveBeenCalledTimes(1);
});

it.each(["", "token=dummy&error=internal-error"])(
    "再設定リンクが無効なら入力を許可しない (%s)",
    (query) => {
        new URLSearchParams(query).forEach((value, key) => params.set(key, value));
        render(<ResetPasswordPage />);
        expect(screen.getByRole("alert")).toHaveTextContent("この再設定リンクは利用できません");
        expect(screen.queryByLabelText("新しいパスワード")).toBeNull();
        expect(document.body).not.toHaveTextContent(/dummy|internal-error/);
        expect(screen.getByRole("link", { name: "再設定メールを申請する" })).toHaveAttribute(
            "href",
            "/forgot-password",
        );
        expect(reset).not.toHaveBeenCalled();
    },
);

it("変更時にトークンが失効していた場合は再申請へ案内する", async () => {
    params.set("token", token);
    reset.mockResolvedValue({ error: { status: 400, code: "INVALID_TOKEN" } });
    render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText("新しいパスワード"), { target: { value: password } });
    fireEvent.click(screen.getByRole("button", { name: "パスワードを変更する" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("この再設定リンクは利用できません");
    expect(screen.queryByLabelText("新しいパスワード")).toBeNull();
    expect(document.body).not.toHaveTextContent(/INVALID_TOKEN|dummy-reset-token/);
});

it("表示を切り替え、変更成功時にパスワードを消去して完了画面へ遷移する", async () => {
    const user = userEvent.setup();
    params.set("token", token);
    const replace = vi.fn();
    reset.mockResolvedValue({ error: null });
    render(<ResetPasswordPage />);
    const input = screen.getByLabelText("新しいパスワード");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "new-password");
    expect(input).toHaveAttribute("maxlength", "128");
    await user.type(input, password);
    await user.tab();
    await user.keyboard("{Enter}");
    expect(input).toHaveAttribute("type", "text");
    await user.keyboard(" ");
    expect(input).toHaveAttribute("type", "password");
    expect(reset).not.toHaveBeenCalled();
    vi.stubGlobal("window", Object.create(window, { location: { value: { replace } } }));
    await user.click(screen.getByRole("button", { name: "パスワードを変更する" }));
    expect(reset).toHaveBeenCalledWith({ newPassword: password, token });
    expect(input).toHaveValue("");
    expect(replace).toHaveBeenCalledWith("/reset-password/success");
});

it("再設定完了画面から手動でログインへ進める", () => {
    render(<ResetPasswordSuccessPage />);
    expect(screen.getByRole("heading")).toHaveTextContent("パスワードを変更しました");
    expect(screen.getByRole("link", { name: "ログインする" })).toHaveAttribute("href", "/login");
});

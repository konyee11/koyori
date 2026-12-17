import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { useLogout } from "./use-logout";

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { signOut } }));

beforeEach(() => {
    signOut.mockReset();
});

it("同じ処理中に複数回呼ばれても1回だけ要求し、APIエラーと通信例外を区別する", async () => {
    const request = Promise.withResolvers<{ error: { message: string } }>();
    signOut.mockReturnValueOnce(request.promise);
    signOut.mockRejectedValueOnce(new Error("fixture"));
    const { result } = renderHook(useLogout);
    let pending: Promise<void> | undefined;

    act(() => {
        pending = result.current.handleLogout();
        void result.current.handleLogout();
    });
    expect(result.current.isSubmitting).toBe(true);
    expect(signOut).toHaveBeenCalledOnce();

    await act(async () => {
        request.resolve({ error: { message: "fixture" } });
        await pending;
    });
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.errorMessage).toBe("ログアウトに失敗しました。もう一度お試しください。");

    await act(async () => result.current.handleLogout());
    expect(signOut).toHaveBeenCalledTimes(2);
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.errorMessage).toBe("通信エラーが発生しました。再度お試しください。");
});

it("ログアウト成功時はログイン画面への置き換えを要求する", async () => {
    const replace = vi.fn();
    signOut.mockResolvedValueOnce({ error: null });
    const { result } = renderHook(useLogout);

    await act(async () => {
        vi.stubGlobal("window", { location: { replace } });
        try {
            await result.current.handleLogout();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    expect(replace).toHaveBeenCalledExactlyOnceWith("/login");
    expect(result.current.errorMessage).toBe("");
});

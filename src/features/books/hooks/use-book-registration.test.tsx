import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerBooksAsFinishedAction } from "@/features/books/actions/register-books-as-finished.ts";
import type { ActionResult } from "@/lib/action-result.ts";
import type { RegisteredFinishedBook } from "../types";
import { useBookRegistration } from "./use-book-registration";

vi.mock("@/features/books/actions/register-books-as-finished.ts", () => ({
    registerBooksAsFinishedAction: vi.fn(),
}));

const registration = vi.mocked(registerBooksAsFinishedAction);
const fetchMock = vi.fn<typeof fetch>();
const input = { books: [{ volumeId: "volume-a", registrationProof: "fixture-proof" }] };
const success = {
    success: true,
    data: [{ volumeId: "volume-a", readingStatus: "finished", readingRecordId: "record-a" }],
} satisfies ActionResult<RegisteredFinishedBook[]>;

beforeEach(() => {
    registration.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

it("0冊では送信せず、同じレンダリング内で連続して呼んでも一度だけ送信する", async () => {
    const { result } = renderHook(() => useBookRegistration(registerBooksAsFinishedAction));
    const action = Promise.withResolvers<ActionResult<RegisteredFinishedBook[]>>();
    registration.mockReturnValueOnce(action.promise);
    const { registerBooks } = result.current;

    await expect(registerBooks({ books: [] })).resolves.toBeNull();
    expect(registration).not.toHaveBeenCalled();

    const requests = act(() => {
        const first = registerBooks(input);
        const duplicate = registerBooks(input);
        expect(registration).toHaveBeenCalledExactlyOnceWith(input);
        action.resolve(success);
        return Promise.all([first, duplicate]);
    });
    await expect(requests).resolves.toEqual([{ kind: "success", books: success.data }, null]);
    expect(result.current.isSubmitting).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
});

it("Actionの応答前に画面を離れた場合は、応答後の詳細GETを開始しない", async () => {
    const { result, unmount } = renderHook(() =>
        useBookRegistration(registerBooksAsFinishedAction),
    );
    const action = Promise.withResolvers<ActionResult<RegisteredFinishedBook[]>>();
    registration.mockReturnValueOnce(action.promise);

    let outcome: ReturnType<typeof result.current.registerBooks> | undefined;
    act(() => {
        outcome = result.current.registerBooks(input);
    });
    unmount();
    action.resolve({ success: false, error: { code: "INTERNAL_ERROR", message: "結果不明" } });

    await expect(outcome).resolves.toBeNull();
    expect(registration).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
});

it("再照会中に画面を離れると詳細GETを中断し、結果を反映しない", async () => {
    const { result, unmount } = renderHook(() =>
        useBookRegistration(registerBooksAsFinishedAction),
    );
    const recheck = Promise.withResolvers<Response>();
    fetchMock.mockReturnValueOnce(recheck.promise);
    registration.mockResolvedValueOnce({
        success: false,
        error: { code: "CONFLICT", message: "登録競合" },
    });

    let outcome: ReturnType<typeof result.current.registerBooks> | undefined;
    await act(async () => {
        outcome = result.current.registerBooks(input);
    });
    expect(result.current.isSubmitting).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    const signal = fetchMock.mock.calls[0][1]?.signal;
    unmount();
    expect(signal?.aborted).toBe(true);
    recheck.reject(new Error("照会の中断"));

    await expect(outcome).resolves.toBeNull();
});

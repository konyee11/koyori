"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type NavigationGuardContextValue = {
    /** 画面を離れる前に確認が必要かどうか。 */
    isBlocked: boolean;
    /** 編集や選択の状態に応じて離脱確認の要否を更新する。 */
    setIsBlocked: (isBlocked: boolean) => void;
};

// Providerの外側で誤って利用した場合を検出するため、初期値をnullにする。
const NavigationGuardContext = createContext<NavigationGuardContextValue | null>(null);

/**
 * 画面やナビゲーションから共通の離脱制御状態を参照・更新する。
 */
export function useNavigationGuard(): NavigationGuardContextValue {
    const context = useContext(NavigationGuardContext);

    if (context === null) {
        throw new Error("useNavigationGuard must be used within NavigationGuardProvider");
    }

    return context;
}

/**
 * 未保存の変更に対する離脱確認の要否を配下のコンポーネントで共有する。
 * 実際の確認表示や画面遷移の制御は、各遷移処理が担当する。
 */
export function NavigationGuardProvider({ children }: { children: ReactNode }) {
    // 初期状態では未保存の変更がないため、離脱確認は不要。
    const [isBlocked, setIsBlocked] = useState(false);

    return (
        <NavigationGuardContext.Provider value={{ isBlocked, setIsBlocked }}>
            {children}
        </NavigationGuardContext.Provider>
    );
}

/**
 * 未保存の状態に応じて離脱確認を行う関数を返す。
 */
export function useConfirmNavigation() {
    const { isBlocked } = useNavigationGuard();

    function confirmNavigation(): boolean {
        // 離脱確認が不要なら遷移を許可する
        if (!isBlocked) return true;

        // ユーザーの確認結果に応じて遷移を許可する
        return window.confirm("選択した本はまだ登録されていません。選択を破棄しますか？");
    }

    return confirmNavigation;
}

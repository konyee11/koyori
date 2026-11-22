import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

// Better Authの認証処理をNext.jsのRoute Handlerに変換する。
// /api/auth/* へのGET・POSTリクエストをBetter Authが処理する。
export const { GET, POST } = toNextJsHandler(auth);

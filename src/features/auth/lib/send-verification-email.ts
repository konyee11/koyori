import { Resend } from "resend";

type SendVerificationEmailParams = {
    to: string;
    url: string;
};

export async function sendVerificationEmail({
                                                to,
                                                url,
                                            }: SendVerificationEmailParams): Promise<void> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;

    if (!apiKey || !from) {
        throw new Error("Resendの環境変数が設定されていません");
    }

    const resend = new Resend(apiKey);

    const { error } = await resend.emails.send({
        from,
        to,
        subject: "【Koyori】メールアドレスの認証",
        text: [
            "Koyoriにご登録いただきありがとうございます。",
            "",
            "以下のURLからメールアドレスを認証してください。",
            url,
            "",
            "このメールに心当たりがない場合は、操作する必要はありません。",
        ].join("\n"),
    });

    if (error) {
        console.error("Resendメール送信エラー", {
            name: error.name,
            statusCode: error.statusCode,
        });

        throw new Error("認証メールの送信に失敗しました");
    }
}
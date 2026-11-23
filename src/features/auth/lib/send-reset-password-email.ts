import { Resend } from "resend";

type SendResetPasswordEmailParams = {
    to: string;
    url: string;
};

export async function sendResetPasswordEmail({
                                                 to,
                                                 url,
                                             }: SendResetPasswordEmailParams): Promise<void> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;

    if (!apiKey || !from) {
        throw new Error("Resendの環境変数が設定されていません");
    }

    const resend = new Resend(apiKey);

    const { error } = await resend.emails.send({
        from,
        to,
        subject: "【Koyori】パスワードの再設定",
        text: [
            "Koyoriのパスワード再設定を受け付けました。",
            "",
            "以下のURLから新しいパスワードを設定してください。",
            url,
            "",
            "このメールに心当たりがない場合は、",
            "何も操作する必要はありません。",
        ].join("\n"),
    });

    if (error) {
        throw new Error("パスワード再設定メールの送信に失敗しました");
    }
}
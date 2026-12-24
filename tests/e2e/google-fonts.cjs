// next/fontのビルド用。フォントファイルの取得が発生しないローカル定義を返す。
const fonts = [
    ["Gilda Display", [400]],
    ["Zen Kaku Gothic New", [400, 500, 700]],
    ["Zen Old Mincho", [400, 500, 700]],
];

module.exports = Object.fromEntries(
    fonts.map(([family, weights]) => [
        `https://fonts.googleapis.com/css2?family=${family.replaceAll(" ", "+")}:wght@${weights.join(";")}&display=swap`,
        weights
            .map(
                (weight) =>
                    `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weight}; src: local('Arial'); }`,
            )
            .join("\n"),
    ]),
);

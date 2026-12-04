import { describe, expect, it } from "vitest";
import {
    validateLocalDatabaseUrl,
    validateTlsEnvironment,
    getLocalTestDatabaseUrl,
    validateRemoteDatabaseUrl,
} from "@/db/connection-guard.mts";
import { Client } from "pg";

const localUrls = {
    development: "postgres://sample:password@localhost:5432/koyori",
    test: "postgres://sample:password@localhost:5432/koyori_test",
    withoutPort: "postgres://sample:password@localhost/koyori",
};

describe("validateTlsEnvironment", () => {
    it("証明書検証を無効化する値を固定メッセージで拒否する", () => {
        expect(() => validateTlsEnvironment("0")).toThrow(
            new Error("TLS certificate verification must not be disabled"),
        );
    });

    it.each([
        ["未設定", undefined],
        ["文字列の1", "1"],
        ["空文字", ""],
        ["文字列のfalse", "false"],
    ])("%sを許可する", (_label, value) => {
        expect(() => validateTlsEnvironment(value)).not.toThrow();
    });
});

describe("validateLocalDatabaseUrl", () => {
    describe("URLの解析", () => {
        it("URL未設定を拒否する", () => {
            expect(() => validateLocalDatabaseUrl(undefined, "koyori")).toThrow(
                "Database URL is required",
            );
        });

        it("空文字列のURLを拒否する", () => {
            expect(() => validateLocalDatabaseUrl("", "koyori")).toThrow(
                "Database URL is required",
            );
        });

        it("不正なURL形式を拒否する", () => {
            expect(() => validateLocalDatabaseUrl("invalid-url", "koyori")).toThrow(
                "Invalid database URL",
            );
        });
    });

    describe("接続先の検証", () => {
        it("正しい開発用URLを許可する", () => {
            expect(validateLocalDatabaseUrl(localUrls.development, "koyori")).toBe(
                localUrls.development,
            );
        });

        it("正しいテストDB用URLを許可する", () => {
            const url = "postgresql://sample:password@127.0.0.1:5432/koyori_test";

            expect(validateLocalDatabaseUrl(url, "koyori_test")).toBe(url);
        });

        it("不正なプロトコルを拒否する", () => {
            expect(() =>
                validateLocalDatabaseUrl("https://sample:password@localhost:5432/koyori", "koyori"),
            ).toThrow("Invalid protocol");
        });

        it("不正なホスト名を拒否する", () => {
            expect(() =>
                validateLocalDatabaseUrl(
                    "postgres://sample:password@example.com:5432/koyori",
                    "koyori",
                ),
            ).toThrow("Invalid hostname");
        });

        it("不正なポート番号を拒否する", () => {
            expect(() =>
                validateLocalDatabaseUrl(
                    "postgres://sample:password@localhost:5433/koyori",
                    "koyori",
                ),
            ).toThrow("Invalid port");
        });

        it("不正なDB名を拒否する", () => {
            expect(() =>
                validateLocalDatabaseUrl(
                    "postgres://sample:password@localhost:5432/koyori_test",
                    "koyori",
                ),
            ).toThrow("Invalid pathname");
        });
    });

    describe("認証情報の検証", () => {
        it.each([
            ["ユーザー名", "postgres://:password@localhost:5432/koyori"],
            ["パスワード", "postgres://sample:@localhost:5432/koyori"],
        ])("%sの欠落を拒否する", (_label, url) => {
            expect(() => validateLocalDatabaseUrl(url, "koyori")).toThrow(
                "Credentials are required",
            );
        });

        it.each([
            [
                "ユーザー名",
                "パーセントエンコード",
                "postgres://sample%ZZ:password@localhost:5432/koyori",
            ],
            [
                "パスワード",
                "パーセントエンコード",
                "postgres://sample:password%ZZ@localhost:5432/koyori",
            ],
            [
                "ユーザー名",
                "UTF-8エンコード",
                "postgres://sample%FF:password@localhost:5432/koyori",
            ],
            [
                "パスワード",
                "UTF-8エンコード",
                "postgres://sample:password%FF@localhost:5432/koyori",
            ],
        ])("%sの不正な%sを拒否する", (_target, _encoding, url) => {
            expect(() => validateLocalDatabaseUrl(url, "koyori")).toThrow(
                "Invalid credential encoding",
            );
        });

        it.each([
            ["ユーザー名", "postgres://sample%00extra:password@localhost:5432/koyori"],
            ["パスワード", "postgres://sample:password%00extra@localhost:5432/koyori"],
        ])("%sに含まれるNUL文字を拒否する", (_label, url) => {
            expect(() => validateLocalDatabaseUrl(url, "koyori")).toThrow(
                "Credentials must not contain NUL characters",
            );
        });
    });

    describe("フラグメント・クエリの検証", () => {
        it("空でないフラグメントを拒否する", () => {
            expect(() =>
                validateLocalDatabaseUrl(
                    "postgres://sample:password@localhost:5432/koyori#section",
                    "koyori",
                ),
            ).toThrow("Unexpected hash");
        });

        it("クエリパラメータの存在を拒否する", () => {
            expect(() =>
                validateLocalDatabaseUrl(
                    "postgres://sample:password@localhost:5432/koyori?host=example.com",
                    "koyori",
                ),
            ).toThrow("Unexpected query parameters");
        });

        it.each([
            ["空のクエリ", "?"],
            ["空のフラグメント", "#"],
            ["空のクエリとフラグメント", "?#"],
        ])("%sを許容する", (_label, suffix) => {
            const url = localUrls.development + suffix;
            expect(validateLocalDatabaseUrl(url, "koyori")).toBe(url);
        });
    });

    describe("URLの正規化", () => {
        it("省略されたポート番号を補完する", () => {
            expect(validateLocalDatabaseUrl(localUrls.withoutPort, "koyori")).toBe(
                localUrls.development,
            );
        });
    });

    describe("pgドライバーとの互換性", () => {
        it("接続先が期待するDBと一致する", () => {
            const url = validateLocalDatabaseUrl(
                "postgresql://sample:password@localhost/koyori",
                "koyori",
            );
            const client = new Client({
                connectionString: url,
            });

            expect(client.host).toBe("localhost");
            expect(client.port).toBe(5432);
            expect(client.database).toBe("koyori");
            expect(client.user).toBe("sample");
        });

        it("特殊文字を含むパスワードを正しく解析する", () => {
            const password = "pass@word:#%/123";
            const encodedPassword = encodeURIComponent(password);
            const url = validateLocalDatabaseUrl(
                `postgresql://sample:${encodedPassword}@localhost:5432/koyori`,
                "koyori",
            );

            const client = new Client({
                connectionString: url,
            });

            expect(client.password).toBe(password);
        });
    });
});

describe("getLocalTestDatabaseUrl", () => {
    it("URL未設定を拒否する", () => {
        expect(() => getLocalTestDatabaseUrl(undefined)).toThrow("Database URL is required");
    });

    it("クラウドDBのURLを拒否する", () => {
        expect(() =>
            getLocalTestDatabaseUrl(
                "postgresql://koyori_app:password@ep-sample-preview-pooler.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
            ),
        ).toThrow("Invalid hostname");
    });

    it("テストDBのURLを拒否する", () => {
        expect(() => getLocalTestDatabaseUrl(localUrls.test)).toThrow("Invalid pathname");
    });

    it("開発DBのURLをテストDB用に変換する", () => {
        expect(getLocalTestDatabaseUrl(localUrls.development)).toBe(localUrls.test);
    });

    it("ポート番号を補完してテストDB用URLに変換する", () => {
        expect(getLocalTestDatabaseUrl(localUrls.withoutPort)).toBe(localUrls.test);
    });
});

describe("validateRemoteDatabaseUrl", () => {
    const remoteUrls = {
        preview: {
            pooled: "postgresql://koyori_app:password@ep-sample-preview-pooler.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
            direct: "postgresql://neondb_owner:password@ep-sample-preview.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
        },
        production: {
            pooled: "postgresql://koyori_app:password@ep-sample-production-pooler.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
            direct: "postgresql://neondb_owner:password@ep-sample-production.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
        },
    };
    const hosts = {
        preview: "ep-sample-preview.c-5.ap-southeast-1.aws.neon.tech",
        production: "ep-sample-production.c-5.ap-southeast-1.aws.neon.tech",
    };

    const validRemoteOptions = {
        environment: "preview",
        mode: "pooled",
        hosts,
    } as const;

    type RemoteOptions = Parameters<typeof validateRemoteDatabaseUrl>[1];

    describe("オプションの検証", () => {
        it("不正な接続方式を拒否する", () => {
            type Mode = RemoteOptions["mode"];
            const mode = "unknown" as Mode;

            const options = {
                ...validRemoteOptions,
                mode,
            } as const;

            expect(() => validateRemoteDatabaseUrl(remoteUrls.preview.direct, options)).toThrow(
                "Invalid connection mode",
            );
        });

        it("不正な環境名を拒否する", () => {
            type Environment = RemoteOptions["environment"];
            const environment = "staging" as Environment;

            const options = {
                ...validRemoteOptions,
                environment,
            } as const;

            expect(() => validateRemoteDatabaseUrl(remoteUrls.production.pooled, options)).toThrow(
                "Invalid environment",
            );
        });

        it.each([
            ["Previewのホスト名が未設定の場合に拒否する", "preview"],
            ["Productionのホスト名が未設定の場合に拒否する", "production"],
        ] as const)("%s", (_label, key) => {
            const invalidHosts = {
                ...hosts,
                [key]: undefined,
            };

            const options = {
                ...validRemoteOptions,
                hosts: invalidHosts,
            } as const;

            expect(() => validateRemoteDatabaseUrl(remoteUrls.preview.pooled, options)).toThrow(
                "Database hosts are required",
            );
        });

        it.each([
            ["Pooledホスト名は拒否する", "ep-sample-pooler.c-5.ap-southeast-1.aws.neon.tech"],
            ["不正なドメインは拒否する", "ep-sample.example.com"],
            ["末尾にハイフンは拒否する", "ep-sample-.c-5.ap-southeast-1.aws.neon.tech"],
            [
                "57文字のエンドポイントは拒否する",
                `ep-${"a".repeat(54)}.c-5.ap-southeast-1.aws.neon.tech`,
            ],
            [
                "正規ドメインの後ろに余分な文字は拒否する",
                "ep-sample.c-5.ap-southeast-1.aws.neon.tech.example.com",
            ],
        ])("%s", (_label, invalidHost) => {
            const options = {
                ...validRemoteOptions,
                hosts: {
                    ...hosts,
                    preview: invalidHost,
                },
            } as const;

            expect(() => validateRemoteDatabaseUrl(remoteUrls.preview.pooled, options)).toThrow(
                "Invalid direct database hosts",
            );
        });

        it("接続対象外の不正なDirectホスト名を拒否する", () => {
            const options = {
                ...validRemoteOptions,
                hosts: {
                    ...hosts,
                    production: "example.com",
                },
            };

            expect(() => validateRemoteDatabaseUrl(remoteUrls.preview.pooled, options)).toThrow(
                "Invalid direct database hosts",
            );
        });

        it("56文字のエンドポイントを許可する", () => {
            const endpoint = `ep-${"a".repeat(53)}`;
            const directHost = `${endpoint}.c-5.ap-southeast-1.aws.neon.tech`;

            const options = {
                ...validRemoteOptions,
                hosts: {
                    ...hosts,
                    preview: directHost,
                },
            } as const;
            const url = `postgresql://koyori_app:password@${endpoint}-pooler.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full`;
            expect(validateRemoteDatabaseUrl(url, options)).toBe(url);
        });

        it("両環境のホスト名が同一の場合に拒否する", () => {
            const invalidHosts = {
                ...hosts,
                production: hosts.preview,
            };

            const options = {
                ...validRemoteOptions,
                hosts: invalidHosts,
            } as const;
            expect(() => validateRemoteDatabaseUrl(remoteUrls.preview.pooled, options)).toThrow(
                "Database hosts must be different",
            );
        });
    });

    describe("URLの解析", () => {
        it("URL未設定を拒否する", () => {
            expect(() => validateRemoteDatabaseUrl(undefined, validRemoteOptions)).toThrow(
                "Database URL is required",
            );
        });

        it("空文字列のURLを拒否する", () => {
            expect(() => validateRemoteDatabaseUrl("", validRemoteOptions)).toThrow(
                "Database URL is required",
            );
        });

        it("不正なURL形式を拒否する", () => {
            expect(() => validateRemoteDatabaseUrl("invalid-url", validRemoteOptions)).toThrow(
                "Invalid database URL",
            );
        });
    });

    describe("接続先の検証", () => {
        it("不正なプロトコルを拒否する", () => {
            expect(() =>
                validateRemoteDatabaseUrl(
                    "https://koyori_app:password@ep-sample-preview-pooler.c-5.ap-southeast-1.aws.neon.tech:5432/koyori?sslmode=verify-full",
                    validRemoteOptions,
                ),
            ).toThrow("Invalid protocol");
        });

        it.each([
            [
                "Preview環境のPooled接続URLを許可する",
                "preview",
                "pooled",
                remoteUrls.preview.pooled,
            ],
            [
                "Preview環境のDirect接続URLを許可する",
                "preview",
                "direct",
                remoteUrls.preview.direct,
            ],
            [
                "Production環境のPooled接続URLを許可する",
                "production",
                "pooled",
                remoteUrls.production.pooled,
            ],
            [
                "Production環境のDirect接続URLを許可する",
                "production",
                "direct",
                remoteUrls.production.direct,
            ],
        ] as const)("%s", (_label, environment, mode, url) => {
            const options = {
                environment,
                mode,
                hosts,
            };
            expect(validateRemoteDatabaseUrl(url, options)).toBe(url);
        });

        it.each([
            ["preview", "pooled", remoteUrls.production.pooled],
            ["production", "pooled", remoteUrls.preview.pooled],
            ["preview", "direct", remoteUrls.production.direct],
            ["production", "direct", remoteUrls.preview.direct],
        ] as const)("%s環境の%s接続で異なる環境への接続を拒否する", (environment, mode, url) => {
            const options = {
                ...validRemoteOptions,
                environment,
                mode,
            };
            expect(() => validateRemoteDatabaseUrl(url, options)).toThrow("Invalid hostname");
        });

        it.each([
            ["preview", "pooled", remoteUrls.preview.direct],
            ["production", "pooled", remoteUrls.production.direct],
            ["preview", "direct", remoteUrls.preview.pooled],
            ["production", "direct", remoteUrls.production.pooled],
        ] as const)("%s環境の%s接続で異なる接続方式のURLを拒否する", (environment, mode, url) => {
            const options = {
                ...validRemoteOptions,
                environment,
                mode,
            };
            expect(() => validateRemoteDatabaseUrl(url, options)).toThrow("Invalid hostname");
        });

        it.each([
            ["外部ドメイン", "example.com"],
            ["未登録のNeonホスト", "ep-unknown-pooler.c-5.ap-southeast-1.aws.neon.tech"],
            [
                "正規ホスト名に似せたドメイン",
                "ep-sample-preview-pooler.c-5.ap-southeast-1.aws.neon.tech.example.com",
            ],
            ["ローカルDB", "localhost"],
        ])("%sを拒否する", (_label, invalidHost) => {
            const url = new URL(remoteUrls.preview.pooled);
            url.hostname = invalidHost;
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Invalid hostname",
            );
        });

        it("不正なポート番号を拒否する", () => {
            const url = new URL(remoteUrls.preview.pooled);
            url.port = "5433";
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Invalid port",
            );
        });

        it("不正なDB名を拒否する", () => {
            const url = new URL(remoteUrls.preview.pooled);
            url.pathname = "/koyori_test";
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Invalid pathname",
            );
        });
    });

    describe("認証情報の検証", () => {
        it.each([
            ["pooled", "neondb_owner"],
            ["direct", "koyori_app"],
        ] as const)("%s接続で許可されていないユーザー名を拒否する", (mode, invalidUser) => {
            const options = {
                ...validRemoteOptions,
                mode,
            };
            const url = new URL(remoteUrls.preview[mode]);
            url.username = invalidUser;
            expect(() => validateRemoteDatabaseUrl(url.toString(), options)).toThrow(
                "Invalid username",
            );
        });

        it.each([
            ["ユーザー名", "", "password", "Invalid username"],
            ["パスワード", "koyori_app", "", "Password is required"],
        ])("%sの欠落を拒否する", (_label, username, password, expectedError) => {
            const url = new URL(remoteUrls.preview.pooled);
            url.username = username;
            url.password = password;
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                expectedError,
            );
        });

        it.each([
            ["パーセントエンコード", "password%ZZ"],
            ["UTF-8エンコード", "password%FF"],
        ])("パスワードの不正な%sを拒否する", (_label, password) => {
            const url = new URL(remoteUrls.preview.pooled);
            url.password = password;
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Invalid credential encoding",
            );
        });

        it("パスワードに含まれるNUL文字を拒否する", () => {
            const url = new URL(remoteUrls.preview.pooled);
            url.password = "password%00extra";

            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Credentials must not contain NUL characters",
            );
        });
    });

    describe("フラグメント・クエリの検証", () => {
        it("空でないフラグメントを拒否する", () => {
            const url = new URL(remoteUrls.preview.pooled);
            url.hash = "#section";
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Unexpected hash",
            );
        });

        it.each([
            ["sslmodeの欠落", ""],
            ["sslmodeの空文字列", "?sslmode="],
            ["暗号化の無効化", "?sslmode=disable"],
            ["暗号化のみを要求する設定", "?sslmode=require"],
            ["ホスト名を検証しない設定", "?sslmode=verify-ca"],
        ])("%sを拒否する", (_label, query) => {
            const url = new URL(remoteUrls.preview.pooled);
            url.search = query;
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Invalid sslmode",
            );
        });

        it.each([
            ["同じ値", "?sslmode=verify-full&sslmode=verify-full"],
            ["異なる値", "?sslmode=verify-full&sslmode=disable"],
        ])("sslmodeの%sの重複を拒否する", (_label, query) => {
            const url = new URL(remoteUrls.preview.pooled);
            url.search = query;
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Duplicate query parameter",
            );
        });

        it.each([
            ["未許可パラメータ", "unknown", "value"],
            ["ホスト名の上書き", "host", "example.com"],
            ["ポート番号の上書き", "port", "5433"],
            ["ユーザー名の上書き", "user", "neondb_owner"],
            ["DB名の上書き", "database", "koyori_test"],
            ["TLS設定への干渉", "ssl", "false"],
        ])("%sを拒否する", (_label, key, value) => {
            const url = new URL(remoteUrls.preview.pooled);
            url.searchParams.append(key, value);
            expect(() => validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toThrow(
                "Unexpected query parameter",
            );
        });

        it.each([
            ["エンコードされたキーによる重複", "&%73slmode=disable", "Duplicate query parameter"],
            [
                "エンコードされた未許可パラメータ",
                "&%68ost=example.com",
                "Unexpected query parameter",
            ],
        ])("%sを拒否する", (_label, suffix, expectedError) => {
            const url = new URL(remoteUrls.preview.pooled);
            expect(() =>
                validateRemoteDatabaseUrl(url.toString() + suffix, validRemoteOptions),
            ).toThrow(expectedError);
        });
    });

    describe("URLの正規化", () => {
        it("省略されたポート番号を補完する", () => {
            const url = new URL(remoteUrls.preview.pooled);
            url.port = "";
            expect(validateRemoteDatabaseUrl(url.toString(), validRemoteOptions)).toBe(
                remoteUrls.preview.pooled,
            );
        });
    });

    describe("pgドライバーとの互換性", () => {
        it.each([
            [
                "preview",
                "pooled",
                "ep-sample-preview-pooler.c-5.ap-southeast-1.aws.neon.tech",
                "koyori_app",
            ],
            [
                "preview",
                "direct",
                "ep-sample-preview.c-5.ap-southeast-1.aws.neon.tech",
                "neondb_owner",
            ],
            [
                "production",
                "pooled",
                "ep-sample-production-pooler.c-5.ap-southeast-1.aws.neon.tech",
                "koyori_app",
            ],
            [
                "production",
                "direct",
                "ep-sample-production.c-5.ap-southeast-1.aws.neon.tech",
                "neondb_owner",
            ],
        ] as const)("%s環境の%s接続を正しく解析する", (environment, mode, host, user) => {
            const options = {
                ...validRemoteOptions,
                environment,
                mode,
            };
            const url = validateRemoteDatabaseUrl(remoteUrls[environment][mode], options);

            const client = new Client({
                connectionString: url,
            });

            expect(client.host).toBe(host);
            expect(client.port).toBe(5432);
            expect(client.database).toBe("koyori");
            expect(client.user).toBe(user);
        });

        it.each(["pass@word:#%/あ", "pass%40word", "password%00extra", "password%ZZ"])(
            "パスワード「%s」を正しく復元する",
            (password) => {
                const url = new URL(remoteUrls.preview.pooled);
                url.password = encodeURIComponent(password);
                const client = new Client({
                    connectionString: validateRemoteDatabaseUrl(url.toString(), validRemoteOptions),
                });
                expect(client.password).toBe(password);
            },
        );

        it("接続文字列のverify-fullが個別指定したSSLオプションを上書きする", () => {
            const client = new Client({
                connectionString: validateRemoteDatabaseUrl(
                    remoteUrls.preview.pooled,
                    validRemoteOptions,
                ),
                ssl: { rejectUnauthorized: true },
            });

            expect(client.ssl).toStrictEqual({});
        });

        it.each([
            ["通常の設定", "?sslmode=verify-full"],
            ["キーのエンコード", "?%73slmode=verify-full"],
            ["値のエンコード", "?sslmode=verify%2Dfull"],
            ["空のフラグメント", "?sslmode=verify-full#"],
        ])("%sでverify-fullを正しく解析する", (_label, suffix) => {
            const url = new URL(remoteUrls.preview.pooled);
            url.search = "";
            const client = new Client({
                connectionString: validateRemoteDatabaseUrl(
                    url.toString() + suffix,
                    validRemoteOptions,
                ),
            });
            expect(client.ssl).toStrictEqual({});
        });
    });
});

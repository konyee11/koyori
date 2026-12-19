type LocalDatabaseName = "koyori" | "koyori_test" | "koyori_e2e";

type RemoteEnvironment = "preview" | "production";

type RemoteConnectionMode = "pooled" | "direct";

type RemoteDatabaseOptions = {
    environment: RemoteEnvironment;
    mode: RemoteConnectionMode;
    hosts: {
        preview: string | undefined;
        production: string | undefined;
    };
};

const DEFAULT_PORT = "5432";
const ALLOWED_PROTOCOLS = ["postgres:", "postgresql:"];
const ALLOWED_PORTS = [DEFAULT_PORT, ""];

export function validateTlsEnvironment(rejectUnauthorized: string | undefined): void {
    if (rejectUnauthorized === "0") {
        throw new Error("TLS certificate verification must not be disabled");
    }
}

export function validateLocalDatabaseUrl(
    databaseUrl: string | undefined,
    expectedDatabase: LocalDatabaseName,
): string {
    const url = parseDatabaseUrl(databaseUrl);

    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
        throw new Error("Invalid protocol");
    }

    const allowedHosts = ["localhost", "127.0.0.1"];
    if (!allowedHosts.includes(url.hostname)) {
        throw new Error("Invalid hostname");
    }

    if (!ALLOWED_PORTS.includes(url.port)) {
        throw new Error("Invalid port");
    }

    if (url.pathname !== `/${expectedDatabase}`) {
        throw new Error("Invalid pathname");
    }

    if (!url.username || !url.password) {
        throw new Error("Credentials are required");
    }

    validateCredentialEncoding(url);

    if (url.hash) {
        throw new Error("Unexpected hash");
    }

    if (url.search) {
        throw new Error("Unexpected query parameters");
    }

    if (!url.port) {
        url.port = DEFAULT_PORT;
    }

    return url.toString();
}

export function getLocalTestDatabaseUrl(databaseUrl: string | undefined): string {
    const url = new URL(validateLocalDatabaseUrl(databaseUrl, "koyori"));
    url.pathname = "/koyori_test";
    return url.toString();
}

export function validateE2eDatabaseUrl(databaseUrl: string | undefined): string {
    const url = new URL(validateLocalDatabaseUrl(databaseUrl, "koyori_e2e"));
    if (decodeURIComponent(url.username) !== "koyori_e2e") {
        throw new Error("Invalid E2E database role");
    }
    return url.toString();
}

export function validateRemoteDatabaseUrl(
    databaseUrl: string | undefined,
    options: RemoteDatabaseOptions,
): string {
    const { preview, production } = validateRemoteOptions(options);

    const expectedUser = options.mode === "pooled" ? "koyori_app" : "neondb_owner";
    const directHost = options.environment === "preview" ? preview : production;
    const expectedHost =
        options.mode === "pooled" ? directHost.replace(".", "-pooler.") : directHost;

    const url = parseDatabaseUrl(databaseUrl);

    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
        throw new Error("Invalid protocol");
    }

    if (url.hostname !== expectedHost) {
        throw new Error("Invalid hostname");
    }

    if (!ALLOWED_PORTS.includes(url.port)) {
        throw new Error("Invalid port");
    }

    if (url.pathname !== "/koyori") {
        throw new Error("Invalid pathname");
    }

    if (url.username !== expectedUser) {
        throw new Error("Invalid username");
    }

    if (!url.password) {
        throw new Error("Password is required");
    }

    validateCredentialEncoding(url);

    if (url.hash) {
        throw new Error("Unexpected hash");
    }

    validateRemoteQueryParameters(url.searchParams);

    if (!url.port) {
        url.port = DEFAULT_PORT;
    }

    return url.toString();
}

function parseDatabaseUrl(databaseUrl: string | undefined): URL {
    if (!databaseUrl) {
        throw new Error("Database URL is required");
    }
    try {
        return new URL(databaseUrl);
    } catch {
        throw new Error("Invalid database URL");
    }
}

function validateRemoteOptions(options: RemoteDatabaseOptions): {
    preview: string;
    production: string;
} {
    if (options.mode !== "pooled" && options.mode !== "direct") {
        throw new Error("Invalid connection mode");
    }

    if (options.environment !== "preview" && options.environment !== "production") {
        throw new Error("Invalid environment");
    }

    const { preview, production } = options.hosts;
    if (!preview || !production) {
        throw new Error("Database hosts are required");
    }

    if (!isValidDirectHost(preview) || !isValidDirectHost(production)) {
        throw new Error("Invalid direct database hosts");
    }

    if (preview === production) {
        throw new Error("Database hosts must be different");
    }

    return { preview, production };
}

function isValidDirectHost(host: string): boolean {
    const pattern = /^ep-[a-z0-9-]+\.c-5\.ap-southeast-1\.aws\.neon\.tech$/;
    const endpoint = host.split(".")[0];

    return (
        pattern.test(host) &&
        !endpoint.endsWith("-pooler") &&
        !endpoint.endsWith("-") &&
        endpoint.length <= 56
    );
}

function validateCredentialEncoding(url: URL): void {
    let decodedUser: string;
    let decodedPassword: string;
    try {
        decodedUser = decodeURIComponent(url.username);
        decodedPassword = decodeURIComponent(url.password);
    } catch {
        throw new Error("Invalid credential encoding");
    }

    if (decodedUser.includes("\0") || decodedPassword.includes("\0")) {
        throw new Error("Credentials must not contain NUL characters");
    }
}

function validateRemoteQueryParameters(searchParams: URLSearchParams): void {
    for (const key of searchParams.keys()) {
        if (key !== "sslmode") {
            throw new Error("Unexpected query parameter");
        }
        if (searchParams.getAll(key).length > 1) {
            throw new Error("Duplicate query parameter");
        }
    }

    if (searchParams.get("sslmode") !== "verify-full") {
        throw new Error("Invalid sslmode");
    }
}

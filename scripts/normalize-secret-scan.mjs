import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const sha = /^[0-9a-f]{40}$/;

function check(condition) {
    if (!condition) throw new Error("Incomplete secret scan");
}

// Git's -z separates commits even when a message or a diff resembles a header.
// Verify the entire original patch before changing any bytes.
export function normalizePatch(raw, framed, revisions, head) {
    check(raw.length > 0 && raw.at(-1) === 10 && !raw.includes(0));
    check(framed.length === raw.length && revisions.endsWith("\n"));
    const ids = revisions.slice(0, -1).split("\n");
    check(ids[0] === head && new Set(ids).size === ids.length);
    const starts = [];
    let offset = 0;
    for (const id of ids) {
        check(sha.test(id) && offset < framed.length);
        const header = Buffer.from(`commit ${id}\n`);
        check(framed.subarray(offset, offset + header.length).equals(header));
        starts.push(offset + "commit ".length);
        const boundary = framed.indexOf(0, offset);
        const end = boundary === -1 ? framed.length : boundary;
        check(end > offset + header.length && framed[end - 1] === 10);
        offset = end;
        if (boundary !== -1) {
            check(boundary < framed.length - 1);
            framed[boundary] = 10;
            offset++;
        }
    }
    check(offset === framed.length && framed.equals(raw));

    // Keep line numbers, fragment offsets and all non-header bytes intact.
    for (const start of starts) framed.fill("-", start, start + 40);
    return framed;
}

function gitOutput(args, file, cwd) {
    const fd = openSync(file, "wx");
    try {
        const result = spawnSync("git", args, { cwd, stdio: ["ignore", fd, "pipe"] });
        check(result.status === 0 && result.stderr.length === 0);
    } finally {
        closeSync(fd);
    }
    return readFileSync(file);
}

export function historyPatch(dir, base, head, cwd = process.cwd()) {
    check(sha.test(base) && sha.test(head) && base !== head);
    const range = `${base}..${head}`;
    const revisions = gitOutput(["rev-list", "--full-history", range, "--"], join(dir, "ids"), cwd);
    // Compare merges with their first parent without restricting the commit walk.
    const log = [
        "log",
        "--format=medium",
        "--patch",
        "--unified=0",
        "--full-history",
        "--diff-merges=first-parent",
        "--no-color",
        "--no-show-signature",
        "--no-ext-diff",
        "--no-textconv",
        "--no-renames",
    ];
    const raw = gitOutput([...log, range, "--"], join(dir, "raw"), cwd);
    const framed = gitOutput([...log, "-z", range, "--"], join(dir, "framed"), cwd);
    return normalizePatch(raw, framed, revisions.toString(), head);
}

export function scanPatch(dir, patch, binary) {
    // Run outside the checkout with only the CLI defaults. Never print scanner output.
    const env = { ...process.env };
    delete env.GITLEAKS_CONFIG;
    delete env.GITLEAKS_CONFIG_TOML;
    const file = join(dir, "scan.patch");
    writeFileSync(file, patch, { flag: "wx" });
    check(patch.length > 0 && readFileSync(file).equals(patch));
    const fd = openSync(file, "r");
    try {
        const args = [
            "stdin",
            "--redact=100",
            "--no-banner",
            "--no-color",
            "--log-level",
            "info",
            "--ignore-gitleaks-allow",
            "--exit-code",
            "42",
        ];
        const result = spawnSync(binary, args, {
            cwd: dir,
            env,
            stdio: [fd, "ignore", "pipe"],
            encoding: "utf8",
        });
        if (result.status === 42) return 42;
        check(result.status === 0);
        check(result.stderr.includes(` INF scanned ~${patch.length} bytes (`));
        check(/ INF no leaks found$/m.test(result.stderr));
        return 0;
    } finally {
        closeSync(fd);
    }
}

if (import.meta.main) {
    const dir = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), "gitleaks-scan-"));
    try {
        const patch = historyPatch(dir, process.env.BASE_SHA, process.env.HEAD_SHA);
        process.exitCode = scanPatch(dir, patch, process.argv[2]);
        if (process.exitCode === 42) {
            console.error("::error::Gitleaks detected potential secrets in the Git commit range.");
        } else {
            console.log("Gitleaks scanned the Git commit range without findings.");
        }
    } catch {
        console.error("::error::Cannot obtain or fully scan the Git history.");
        process.exitCode = 1;
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

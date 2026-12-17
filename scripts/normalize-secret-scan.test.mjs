import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { historyPatch, normalizePatch, scanPatch } from "./normalize-secret-scan.mjs";

function temp(t) {
    const dir = mkdtempSync(join(tmpdir(), "scan-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

const binary = process.env.GITLEAKS_BIN || "gitleaks";
// Stable, high-entropy fixtures avoid random failures at rule entropy thresholds.
function digest(label) {
    return createHash("sha256").update(label).digest("hex").slice(0, 40);
}
const head = digest("head");
const parent = digest("parent");
const ids = `${head}\n${parent}\n`;
const first = `commit ${head}\n\n    message\n\n+SourceGraphic\n`;
const last = `commit ${parent}\n\n    previous\n\n+line\n`;

function normalize(body) {
    return normalizePatch(
        Buffer.from(first + "\n" + body),
        Buffer.from(first + "\0" + body),
        ids,
        head,
    );
}

test("only generated hashes change, including with CRLF and non-UTF-8 bytes", (t) => {
    const raw = Buffer.from(first + "\n" + last);
    assert.equal(scanPatch(temp(t), raw, binary), 42);
    const normalized = normalize(last);
    assert.equal(scanPatch(temp(t), normalized, binary), 0);
    const mask = "-".repeat(40);
    assert.ok(
        normalized.equals(
            Buffer.from(first.replace(head, mask) + "\n" + last.replace(parent, mask)),
        ),
    );
    const body = Buffer.concat([Buffer.from(last), Buffer.from([0xff, 13, 10])]);
    const patch = normalizePatch(body, Buffer.from(body), parent + "\n", parent);
    assert.ok(patch.subarray(47).equals(body.subarray(47)));
});

// Construct synthetic values only at runtime, never write them to Git objects or test output.
for (const [name, prefix] of [
    ["added", "+"],
    ["removed", "-"],
    ["message", "    "],
]) {
    test(`detects secrets in ${name} lines even with an allow comment`, (t) => {
        const token = "ghp_" + digest("sample").slice(0, 36);
        const patch = normalize(last + prefix + token + " // gitleaks:allow\n");
        assert.equal(scanPatch(temp(t), patch, binary), 42);
    });
    test(`detects a Sourcegraph value in a fake ${name} header`, (t) => {
        const patch = normalize(last + prefix + "commit " + head + "\n");
        assert.equal(scanPatch(temp(t), patch, binary), 42);
    });
}

test("detects a prefixed Sourcegraph token in source code", (t) => {
    const token = "sgp_" + digest("prefixed");
    const patch = normalize(last + `+const value = "${token}";\n`);
    assert.equal(scanPatch(temp(t), patch, binary), 42);
});

test("rejects incomplete or inconsistent Git outputs", () => {
    const raw = first + "\n" + last;
    const framed = first + "\0" + last;
    for (const [a, b, commits] of [
        ["", "", ids],
        [raw, framed, ""],
        [raw, framed, ids.slice(0, -1)],
        [raw, framed, head + "\n"],
        [raw, framed, parent + "\n" + head + "\n"],
        [raw, framed, ids.replace(parent, head)],
        [raw, raw, ids],
        [first + "\n" + last.slice(0, 48), first + "\0" + last.slice(0, 48), ids],
        [raw, framed.replace("line", "li\0e"), ids],
        [raw, framed.replace("line", "lost"), ids],
        [raw.slice(0, -2), framed, ids],
        [raw, framed.slice(0, -2), ids],
        [raw.slice(0, -1), framed.slice(0, -1), ids],
        [raw, framed.slice(0, -1) + "\0", ids],
    ]) {
        assert.throws(() => normalizePatch(Buffer.from(a), Buffer.from(b), commits, head));
    }
});

test("checks both merge parents' history and the merge-only change", (t) => {
    const cwd = temp(t);
    const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
    git("init", "-q");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.invalid");
    function commit(message, ...parents) {
        writeFileSync(join(cwd, "file"), message + "\n");
        git("add", "file");
        return git(
            "commit-tree",
            git("write-tree"),
            "-m",
            message,
            ...parents.flatMap((p) => ["-p", p]),
        );
    }
    const base = commit("base");
    const left = commit("left", base);
    const right = commit("right", base);
    const merge = commit("merge", left, right);
    // A successful Git command with stderr output must also fail closed.
    const previousTrace = process.env.GIT_TRACE;
    try {
        process.env.GIT_TRACE = "1";
        assert.throws(() => historyPatch(temp(t), base, merge, cwd));
    } finally {
        if (previousTrace === undefined) delete process.env.GIT_TRACE;
        else process.env.GIT_TRACE = previousTrace;
    }
    const patch = historyPatch(temp(t), base, merge, cwd).toString();
    assert.equal(patch.match(/^commit -{40}$/gm)?.length, 3);
    assert.match(patch, /^-left\n\+merge$/m);
    assert.match(patch, /^\+right$/m);
    assert.match(patch, /^\+left$/m);
    const token = "ghp_" + digest("sample").slice(0, 36);
    assert.equal(scanPatch(temp(t), Buffer.from(patch.replace("+merge", "+" + token)), binary), 42);
    assert.throws(() => historyPatch(temp(t), base, head, cwd));
    assert.throws(() => historyPatch(temp(t), base, base, cwd));
});

test("rejects empty input, scanner errors, short scans and missing completion logs", (t) => {
    assert.throws(() => scanPatch(temp(t), Buffer.alloc(0), binary));
    for (const command of [
        "exit 2",
        "exit 0",
        "echo ' INF scanned ~1 bytes ('",
        "echo ' INF scanned ~0 bytes ('; echo ' INF no leaks found'",
    ]) {
        const stub = join(temp(t), "scanner");
        writeFileSync(stub, "#!/bin/sh\nexec >&2\n" + command + "\n", { mode: 0o700 });
        assert.throws(() => scanPatch(temp(t), Buffer.from("x"), stub));
    }
});

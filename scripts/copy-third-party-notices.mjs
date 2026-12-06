import { copyFileSync, mkdirSync } from "node:fs";

const source = new URL("../THIRD_PARTY_NOTICES.md", import.meta.url);
const destination = new URL("../public/third-party-notices.txt", import.meta.url);

mkdirSync(new URL("../public/", import.meta.url), { recursive: true });

copyFileSync(source, destination);

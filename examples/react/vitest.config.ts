import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Les tests de l'exemple tournent contre la **source** des packages, comme la
 * démo : ils prouvent le moteur tel qu'il est dans le repo, pas un build. Les
 * scénarios se jouent à l'écran, avec React Testing Library, sur les deux
 * implémentations.
 */
export default defineConfig({
    resolve: {
        alias: {
            "react-slz-form": source("../../packages/react-form/src/index.ts"),
            "core-slz-form": source("../../packages/form/src/index.ts"),
        },
        tsconfigPaths: true,
    },
    test: {
        include: ["test/**/*.test.{ts,tsx}"],
        environment: "jsdom",
        globals: true,
        setupFiles: ["test/setup.ts"],
    },
});

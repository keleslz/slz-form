/**
 * Ce que le moteur garantit **hors écran** : des propriétés qu'aucun scénario
 * à l'écran ne peut distinguer, vérifiées directement sur un formulaire.
 */
import { FormController } from "core-slz-form";
import { beforeEach, describe, expect, it } from "vitest";
import { apiIdle, configureApi, getDealer, resetApi } from "@/api";
import { lookup, type VehicleOrderFields } from "@/form";
import { until } from "../helpers";

describe("Garanties du moteur", () => {
    beforeEach(() => {
        resetApi();
    });

    it("B5 — 🐛 démonter un champ avorte son appel en vol : rien n'est écrit après", async () => {
        configureApi({ latency: (operation) => (operation === "getDealer" ? 60 : 0) });
        const form = new FormController<VehicleOrderFields>({ name: "b5" });
        const search = form.field("dealerSearch");
        const name = form.field("dealerName", {
            behaviors: [lookup({
                field: "dealerName",
                watch: ["dealerSearch"],
                fetch: async ({ dealerSearch }) => (await getDealer(dealerSearch ?? ""))?.name,
            })],
        });
        search.mount();
        name.mount();

        search.change("d-1");
        await until(() => name.hasFlag("loading"));
        name.unmount();
        await apiIdle(); // la réponse arrive après le démontage

        expect(name.snapshot.value).toBeUndefined();
        expect(name.hasFlag("loading")).toBe(false);
    });

    it("B66 — 🐛 « requis » n'est pas contourné par `[]`", async () => {
        const form = new FormController<{ tags: string[] }>({ name: "b66-array" });
        const tags = form.field("tags", { required: true });
        tags.mount();
        tags.change([]);
        await until(() => tags.snapshot.errors.length > 0);
        expect(tags.snapshot.errors).toHaveLength(1);
    });

    it.fails("B66 — 🕳️ `{}` compte comme une valeur pour `required` : à une règle de le dire", async () => {
        const form = new FormController<{ extra: Record<string, string> }>({ name: "b66-object" });
        const extra = form.field("extra", { required: true });
        extra.mount();
        extra.change({});
        await until(() => extra.hasAny("valid", "error")); // la règle a conclu
        expect(extra.snapshot.errors).toHaveLength(1);
    });

    it("B72 — 🐛 une référence lue sur la mauvaise clé ne compile pas", () => {
        const form = new FormController<VehicleOrderFields>({ name: "b72" });
        form.field("dealership");
        // @ts-expect-error — `dealerId` n'existe pas dans la carte : la faute de frappe est une erreur de compilation ici.
        expect(form.get("dealerId")).toBeNull();
        expect(form.get("dealership")).not.toBeNull();
    });
});

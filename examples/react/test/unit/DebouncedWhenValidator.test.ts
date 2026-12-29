import { FormController, IValidator, type ValidationReport } from "core-slz-form";
import { describe, expect, it } from "vitest";
import { DebouncedWhenValidator } from "@/form";
import { until } from "../helpers";

/** Compte ses passes, pour rendre le debounce mesurable. */
class CountingValidator extends IValidator<string> {
    runs = 0;
    protected validate(value: string, report: ValidationReport): void {
        this.runs += 1;
        report.errorIf(value === "bad", "bad");
    }
}

type Fields = { mode: "create" | "edit"; value: string };

function setup() {
    const inner = new CountingValidator();
    const form = new FormController<Fields>({ name: "debounced-when" });
    const mode = form.field("mode", { initialValue: "create" });
    const field = form.field("value", {
        validator: new DebouncedWhenValidator(inner, {
            delay: 50,
            watch: ["mode"],
            when: (ctx) => ctx.watched("mode")?.value === "edit",
        }),
    });
    field.mount();
    return { inner, mode, field, settled: () => until(() => !form.isBusy) };
}

describe("DebouncedWhenValidator", () => {
    it("part sans délai quand la condition ne tient pas", async () => {
        const { inner, field, settled } = setup();
        field.change("a");
        field.change("b");
        field.change("bad");
        await settled();
        expect(inner.runs).toBe(3);
        expect(field.snapshot.errors).toEqual(["bad"]);
    });

    it("diffère et ne garde que la dernière valeur de la salve quand la condition tient", async () => {
        const { inner, mode, field, settled } = setup();
        mode.change("edit");
        await settled();
        const before = inner.runs;
        field.change("a");
        field.change("b");
        field.change("bad");
        expect(field.hasFlag("loading")).toBe(true);
        await until(() => inner.runs > before); // la salve est partie
        await settled();
        expect(inner.runs - before).toBe(1);
        expect(field.snapshot.errors).toEqual(["bad"]);
    });

    it("`flush` fait partir la passe différée sans attendre", async () => {
        const { inner, mode, field, settled } = setup();
        mode.change("edit");
        await settled();
        const before = inner.runs;
        field.change("bad");
        field.blur();
        await settled();
        expect(inner.runs - before).toBe(1);
        expect(field.snapshot.errors).toEqual(["bad"]);
    });
});

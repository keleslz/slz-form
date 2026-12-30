import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FormController, FormRegister } from "core-slz-form";
import { hooksForRegister } from "../src/hooksForRegister";

afterEach(cleanup);

type AddressFields = { postcode: string; city: string };
type OrderFields = { qty: number };
type Forms = { address: AddressFields; order: OrderFields };

function setup() {
    const addressForm = new FormController<AddressFields>({ name: "address" });
    const orderForm = new FormController<OrderFields>({ name: "order" });
    const register = new FormRegister<Forms>({ values: [addressForm, orderForm] });
    return { addressForm, orderForm, register, ...hooksForRegister(register) };
}

describe("hooksForRegister", () => {
    it("formOf rend le formulaire enregistré sous ce nom, typé par sa map", () => {
        const { addressForm, orderForm, formOf } = setup();

        expect(formOf("address")).toBe(addressForm);
        expect(formOf("order")).toBe(orderForm);

        // la map est retrouvée : le nom de champ est vérifié dessus
        const postcode = formOf("address").field("postcode", {});
        expect(postcode.name).toBe("postcode");

        // vérifié par le compilateur, jamais exécuté
        function wrong(): void {
            // @ts-expect-error — "street" n'est pas un champ de AddressFields
            formOf("address").field("street", {});
            // @ts-expect-error — "nope" n'est pas un formulaire de Forms
            formOf("nope");
        }
        expect(wrong).toBeTypeOf("function");
    });

    it("formOf est celui du registre", () => {
        const { register, formOf } = setup();

        expect(formOf).toBe(register.formOf);
    });

    it("la forme explicite accepte un registre déclaré sans map", () => {
        const addressForm = new FormController<AddressFields>({ name: "address" });
        const untypedRegister = new FormRegister({ values: [addressForm] });
        const { formOf } = hooksForRegister<Forms>(untypedRegister);

        expect(formOf("address")).toBe(addressForm);
        expect(formOf("address").field("postcode", {}).name).toBe("postcode");

        // vérifié par le compilateur, jamais exécuté
        function wrong(): void {
            // @ts-expect-error — "street" n'est pas un champ de AddressFields
            formOf("address").field("street", {});
            // @ts-expect-error — "nope" n'est pas un formulaire de Forms
            formOf("nope");
        }
        expect(wrong).toBeTypeOf("function");
    });

    it("la forme explicite refuse un registre déclaré avec une autre map", () => {
        type OtherForms = { signup: { email: string } };
        const otherRegister = new FormRegister<OtherForms>({ values: [] });

        // vérifié par le compilateur, jamais exécuté
        function wrong(): void {
            // @ts-expect-error — OtherForms n'est pas Forms
            hooksForRegister<Forms>(otherRegister);
        }
        expect(wrong).toBeTypeOf("function");
    });

    it("formOf échoue bruyamment sur un nom déclaré dans la map mais absent du registre", () => {
        const register = new FormRegister<Forms>({ values: [] });
        const { formOf } = hooksForRegister(register);

        expect(() => formOf("address")).toThrow(/Unknown form "address"/);
    });

    it("useFieldOf déclare le champ sur le formulaire nommé et suit sa valeur", () => {
        const { addressForm, useFieldOf } = setup();

        function Postcode(): React.ReactElement {
            const field = useFieldOf("address", { name: "postcode", required: true });
            return (
                <input
                    aria-label="postcode"
                    value={field.value ?? ""}
                    disabled={field.hasFlag("locked")}
                    onChange={(event) => field.onChange(event.target.value)}
                />
            );
        }

        render(<Postcode />);
        const input = screen.getByLabelText<HTMLInputElement>("postcode");

        fireEvent.change(input, { target: { value: "75001" } });

        expect(input.value).toBe("75001");
        expect(addressForm.get("postcode")?.snapshot.value).toBe("75001");
        expect(addressForm.get("postcode")?.hasFlag("required", "mounted")).toBe(true);
    });

    it("useFieldOf contraint le nom du champ à la map du formulaire nommé", () => {
        const { useFieldOf } = setup();

        function Wrong(): null {
            // @ts-expect-error — "qty" appartient à order, pas à address
            useFieldOf("address", { name: "qty" });
            // @ts-expect-error — "nope" n'est pas un formulaire de Forms
            useFieldOf("nope", { name: "postcode" });
            return null;
        }

        expect(Wrong).toBeTypeOf("function");
    });

    it("useFieldOf laisse l'appelant fixer le type de valeur", () => {
        const { orderForm, useFieldOf } = setup();

        function Qty(): React.ReactElement {
            const field = useFieldOf<"order", "qty", number>("order", { name: "qty", initialValue: 2 });
            return <output aria-label="qty">{field.value}</output>;
        }

        render(<Qty />);

        expect(screen.getByLabelText("qty").textContent).toBe("2");
        expect(orderForm.get("qty")?.snapshot.value).toBe(2);
    });
});

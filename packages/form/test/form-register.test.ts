import { describe, expect, expectTypeOf, it } from "vitest";
import { FormController, FormRegister } from "../src/index";

type AddressFields = { postcode: string; city: string };
type OrderFields = { qty: number };
type Forms = { address: AddressFields; order: OrderFields };

function setup() {
    const addressForm = new FormController<AddressFields>({ name: "address" });
    const orderForm = new FormController<OrderFields>({ name: "order" });
    const register = new FormRegister<Forms>({ values: [addressForm, orderForm] });
    return { addressForm, orderForm, register };
}

describe("FormRegister : résolution par nom", () => {
    it("require rend l'instance enregistrée sous ce nom", () => {
        const { addressForm, orderForm, register } = setup();

        expect(register.require("address")).toBe(addressForm);
        expect(register.require("order")).toBe(orderForm);
    });

    it("require échoue bruyamment sur un nom inconnu, en citant les noms enregistrés", () => {
        const register = new FormRegister({ values: [new FormController({ name: "address" })] });

        expect(() => register.require("adress")).toThrow(
            '[slz] Unknown form "adress". Registered: address.',
        );
    });

    it("require cite (none) quand le registre est vide", () => {
        const register = new FormRegister<Forms>({ values: [] });

        expect(() => register.require("address")).toThrow(/Unknown form "address"\. Registered: \(none\)/);
    });

    it("refuse deux formulaires du même nom", () => {
        expect(
            () =>
                new FormRegister({
                    values: [new FormController({ name: "address" }), new FormController({ name: "address" })],
                }),
        ).toThrow(/Duplicate form name "address"/);
    });

    it("get rend null sur un nom inconnu, et l'instance sinon", () => {
        const { addressForm } = setup();
        const register = new FormRegister({ values: [addressForm] });

        expect(register.get("nope")).toBeNull();
        expect(register.get("address")).toBe(addressForm);
    });

    it("formOf déstructuré garde son lien à l'instance", () => {
        const { addressForm, register } = setup();
        const { formOf } = register;

        expect(formOf("address")).toBe(addressForm);
        expect(() => formOf("order")).not.toThrow();
    });

    it("formOf déstructuré échoue comme require sur un nom absent du registre", () => {
        const register = new FormRegister<Forms>({ values: [] });
        const { formOf } = register;

        expect(() => formOf("order")).toThrow(/Unknown form "order"/);
    });
});

describe("FormRegister : typé par la map des formulaires", () => {
    it("require, get et formOf rendent le formulaire typé par sa map", () => {
        const { register, addressForm } = setup();

        expectTypeOf(register.require("address")).toEqualTypeOf<FormController<AddressFields>>();
        expectTypeOf(register.get("order")).toEqualTypeOf<FormController<OrderFields> | null>();
        expectTypeOf(register.formOf("order")).toEqualTypeOf<FormController<OrderFields>>();

        // all() rend une union de contrôleurs : chaque élément garde sa map
        const forms: readonly (FormController<AddressFields> | FormController<OrderFields>)[] = register.all();
        expect(forms.length).toBe(2);
        expect(register.all().includes(addressForm)).toBe(true);

        // la map est retrouvée : le nom de champ est vérifié dessus
        const postcode = register.require("address").field("postcode", {});
        expect(postcode.name).toBe("postcode");

        // vérifié par le compilateur, jamais exécuté
        function wrong(): void {
            // @ts-expect-error : "street" n'est pas un champ de AddressFields
            register.require("address").field("street", {});
            // @ts-expect-error : "nope" n'est pas un formulaire de Forms
            register.require("nope");
            // @ts-expect-error : "nope" n'est pas un formulaire de Forms
            register.get("nope");
            // @ts-expect-error : "nope" n'est pas un formulaire de Forms
            register.formOf("nope");
        }
        expect(wrong).toBeTypeOf("function");
    });

    it("sans paramètre de type, tout nom compile et rend un FormController<any>", () => {
        const register = new FormRegister({ values: [] });

        // vérifié par le compilateur, jamais exécuté : aucun @ts-expect-error
        function anyName(): void {
            register.require("whatever");
            register.get("whatever");
            register.formOf("whatever");
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            expectTypeOf(register.require("whatever")).toEqualTypeOf<FormController<any>>();
        }
        expect(anyName).toBeTypeOf("function");
    });
});

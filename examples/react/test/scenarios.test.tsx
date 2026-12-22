/**
 * Commande de véhicule : les 80 comportements de la spécification, rejoués
 * **à l'écran**, sur les deux implémentations. Le même scénario, les mêmes
 * attentes ; seul le composant rendu change.
 *
 * Légende des titres :
 *   🐛  un piège classique de ce genre de formulaire — le test prouve qu'il est évité ;
 *   🕳️  un trou connu, écrit en `it.fails` : il passera le jour où le trou sera
 *       comblé, et cassera alors pour qu'on le retire ;
 *   ⬜  hors formulaire (routing, dialogues), noté en `it.todo` pour garder la numérotation.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiCalls, configureApi, resetApi, SAMPLE_RECORD, savedOrders, type ApiOptions } from "@/api";
import { REQUIRED_MESSAGE } from "@/page/with-slz/field";
import { AdvisorActiveValidator, OrderNumberValidator, PlateValidator, PostcodeValidator, type OrderMode } from "@/form";
import { Page } from "@/page";
import {
    blur,
    button,
    shell,
    choose,
    disabled,
    errorShown,
    hasButton,
    loading,
    message,
    notice,
    optionLabels,
    optionValues,
    sectionHidden,
    setChannel,
    setRole,
    settled,
    status,
    suggestionsOf,
    tick,
    toggle,
    typeInto,
    validity,
    valueOf,
    visible,
    wait,
} from "./screen";

const UNVERIFIED_MESSAGE = "Vérification indisponible";
const SERVER_MESSAGE = "Refusé par le serveur (422)";

/** Les deux implémentations, par l'onglet que `?tab=` sélectionne. */
const TABS: readonly [string, string][] = [
    ["slz-form", "with-slz"],
    ["React pur", "without-slz"],
];

describe.each(TABS)("Commande · %s", (_tab, tabId) => {
    beforeEach(() => {
        // Les temporisations (latences simulées, débounces) tournent sur une horloge
        // contrôlée qui suit aussi le temps réel : `wait(ms)` avance exactement de
        // `ms`, et les attentes `waitFor` continuent de fonctionner.
        vi.useFakeTimers({ shouldAdvanceTime: true });
        resetApi();
        configureApi({ latency: () => 0 });
    });
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    /** Monte la coquille sur l'onglet testé, en création. */
    function mount() {
        window.history.replaceState(null, "", `?tab=${tabId}`);
        render(<Page />);
    }

    /**
     * Ouvre une commande : `create`, `edit` (la commande de démo) ou l'id d'une
     * commande que la fausse API connaît ; attend qu'elle soit à l'écran.
     */
    async function open(target: OrderMode | string = "create", api: ApiOptions = {}) {
        configureApi(api);
        mount();
        if (target !== "create") {
            const id = target === "edit" ? SAMPLE_RECORD.id : target;
            fireEvent.click(screen.getByText(`Modifier ${id}`));
            await waitFor(() => expect(visible("N° de commande")).toBe(true));
        }
    }

    /** Le minimum pour qu'une commande soit valide, en création. */
    async function fillValid() {
        toggle("Numérotation auto", false);
        await settled();
        typeInto("N° de commande", "CMD-2999");
        choose("Pays de livraison", "FR");
        await waitFor(() => expect(optionValues("Marque")).toHaveLength(3));
        choose("Marque", "aurora");
        await waitFor(() => expect(optionValues("Modèle").length).toBeGreaterThan(0));
        choose("Modèle", "aurora-city");
        await settled();
    }

    async function submit(label = "Créer la commande") {
        fireEvent.click(button(label));
        await waitFor(() => expect(message()).toMatch(/Enregistré|Refusé|échoué/), { timeout: 4000 });
    }

    // ═══════════════════════════════════════════════════════════════════════
    describe("Valeurs initiales et cycle de vie", () => {
        it("B1 — les valeurs initiales constantes, dont le contexte venu de l'environnement", async () => {
            await open();
            expect(visible("Code parrainage")).toBe(true); // création
            expect(visible("Reprise de l'ancien véhicule")).toBe(true); // toggle activé
            expect(valueOf("Pays de livraison")).toBe("");
        });

        it("B2 — en édition, l'enregistrement est normalisé au chargement et aucun champ ne montre d'erreur", async () => {
            await open("edit");
            await settled();
            expect(valueOf("Téléphone")).toBe("+33612345678");
            expect(valueOf("Devise")).toBe("EUR");
            // Chargé, pas touché : aucun champ ne s'allume, même ceux qui ont une règle.
            expect(document.querySelectorAll(".ofield--error, .ocheck--error")).toHaveLength(0);
            expect(document.querySelectorAll(".chip--touched")).toHaveLength(0);
        });

        it("B3 — 🐛 ouvrir une autre commande resynchronise tout l'état", async () => {
            await open("edit");
            await settled();
            expect(valueOf("Contact")).toBe("Ada Lovelace");
            fireEvent.click(screen.getByText("Modifier CMD-1002"));
            await waitFor(() => expect(valueOf("Contact")).toBe("Grace Hopper"));
            await settled();
            expect(valueOf("Plaque")).toBe("ZZ-999-ZZ");
            expect(valueOf("Pays de livraison")).toBe("CH");
        });

        it("B3 — recliquer la commande déjà ouverte ne bloque pas sur le chargement", async () => {
            await open("edit");
            await settled();
            fireEvent.click(screen.getByText(`Modifier ${SAMPLE_RECORD.id}`));
            await settled();
            expect(visible("N° de commande")).toBe(true);
            expect(valueOf("Contact")).toBe("Ada Lovelace");
            expect(document.querySelector(".loader")).toBeNull();
        });

        it.fails("B3 — 🕳️ « Réinitialiser » ne revient pas à l'enregistrement chargé : pas de nouvelle valeur initiale", async () => {
            await open("edit");
            await settled();
            typeInto("Contact", "brouillon");
            fireEvent.click(button("Réinitialiser"));
            await settled();
            expect(valueOf("Contact")).toBe("Ada Lovelace");
        });

        it("B4 — le formulaire d'édition n'apparaît qu'une fois l'enregistrement chargé, déjà rempli", async () => {
            configureApi({ latency: (operation) => (operation === "getOrder" ? 60 : 0) });
            // Ce que le navigateur aurait peint : la valeur du n° **à sa première insertion** dans le document.
            const inserted: string[] = [];
            const observer = new MutationObserver(() => {
                if (inserted.length === 0) {
                    const shellOf = shell("N° de commande");
                    const input = shellOf?.querySelector("input");
                    if (input instanceof HTMLInputElement) {
                        inserted.push(input.value);
                    }
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
            try {
                mount();
                fireEvent.click(screen.getByText("Modifier CMD-1001"));
                expect(screen.getByText(/Chargement de la commande/)).toBeInTheDocument();
                expect(visible("N° de commande")).toBe(false);
                await waitFor(() => expect(visible("N° de commande")).toBe(true));
                await Promise.resolve();
                expect(inserted).toEqual(["CMD-1001"]);
                expect(valueOf("Email")).toBe("ada@example.com");
            } finally {
                observer.disconnect();
            }
        });
    });

    // ═══════════════════════════════════════════════════════════════════════
    describe("Visibilité", () => {
        const DEALER_LABELS = ["Recherche par nom", "Recherche par code", "Nom", "Code", "Adresse"];

        it("B6 B7 B8 — le canal masque les 5 champs du concessionnaire d'un coup, et les rend", async () => {
            await open();
            expect(DEALER_LABELS.every(visible)).toBe(true);
            setChannel("web");
            expect(DEALER_LABELS.some(visible)).toBe(false);
            expect(sectionHidden("Concessionnaire livreur")).toBe(true);
            setChannel("dealer");
            expect(DEALER_LABELS.every(visible)).toBe(true);
            expect(sectionHidden("Concessionnaire livreur")).toBe(false);
        });

        it("B9 — un champ visible seulement avec la permission", async () => {
            await open();
            expect(visible("Note interne")).toBe(false);
            setRole("salesManager");
            expect(visible("Note interne")).toBe(true);
        });

        it("B10 — une section derrière un feature toggle", async () => {
            await open();
            toggle("reprise", false);
            expect(visible("Reprise de l'ancien véhicule")).toBe(false);
            expect(visible("Plaque reprise")).toBe(false);
            toggle("reprise", true);
            expect(visible("Reprise de l'ancien véhicule")).toBe(true);
        });

        it("B11 — en édition, une commande livrée masque le financement", async () => {
            await open("edit");
            toggle("livrée", true);
            expect(visible("Financement")).toBe(false);
            expect(visible("Mensualité")).toBe(false);
            expect(visible("Devise")).toBe(false);
        });

        it("B12 — un champ présent en création, absent en édition — et absent du payload", async () => {
            await open();
            expect(visible("Code parrainage")).toBe(true);
            await fillValid();
            await submit();
            expect("referralCode" in (savedOrders()[0]?.payload ?? {})).toBe(true);

            cleanup();
            resetApi();
            configureApi({ latency: () => 0 });
            await open("edit");
            expect(visible("Code parrainage")).toBe(false);
            await settled();
            await submit("Enregistrer");
            expect("referralCode" in (savedOrders()[0]?.payload ?? {})).toBe(false);
        });

        it.todo("B13 — ⬜ widget différent selon le mode ou le canal : la vue");

        it("B14 — le stagiaire : la plupart des sections masquées, le reste éditable ; un texte à la place du bouton", async () => {
            await open();
            setRole("trainee");
            await settled();
            for (const label of ["Recherche par nom", "Marque", "Conseiller", "Financement", "Reprise de l'ancien véhicule", "Note interne"]) {
                expect(visible(label), label).toBe(false);
            }
            expect(visible("Pays de livraison")).toBe(true);
            typeInto("Contact", "Ada");
            expect(valueOf("Contact")).toBe("Ada");
            expect(disabled("Contact")).toBe(false);
            expect(hasButton("Créer la commande")).toBe(false);
            expect(notice()).toMatch(/pas les droits/);
        });

        it("B15 — un champ dérivé, en lecture seule, rempli par le concessionnaire choisi", async () => {
            await open();
            expect(disabled("Adresse")).toBe(true);
            typeInto("Recherche par nom", "d-2");
            await waitFor(() => expect(valueOf("Adresse")).toBe("2 place de la Gare, Lyon"));
        });

        it.todo("B16 — ⬜ accès aux routes : le routing");
    });

    // ═══════════════════════════════════════════════════════════════════════
    describe("Éditabilité et verrouillage", () => {
        it("le pays de livraison est fixé à la création : verrouillé en édition", async () => {
            await open("edit");
            await settled();
            expect(disabled("Pays de livraison")).toBe(true);
            cleanup();
            await open("create");
            await settled();
            expect(disabled("Pays de livraison")).toBe(false);
        });

        it("en édition, choisir un concessionnaire ne réécrit pas le pays verrouillé", async () => {
            await open("edit");
            await settled();
            typeInto("Recherche par nom", "d-3"); // Autohaus Nord, DE
            await waitFor(() => expect(valueOf("Nom")).toBe("Autohaus Nord"));
            await settled();
            expect(valueOf("Pays de livraison")).toBe("FR");
            expect(valueOf("Code postal")).toBe("69001");
        });

        it("B17 — sur le web, en création, rien n'est éditable sauf pour le chef des ventes", async () => {
            await open();
            setChannel("web");
            await settled();
            expect(disabled("Email")).toBe(true);
            expect(disabled("Financement")).toBe(true);
            setRole("salesManager");
            expect(disabled("Email")).toBe(false);
            expect(disabled("Financement")).toBe(false);
        });

        it("B18 — sur le web, en édition, le financement reste éditable par tous, le reste seulement par le chef des ventes", async () => {
            await open("edit");
            setChannel("web");
            await settled();
            expect(disabled("Mensualité")).toBe(false);
            expect(disabled("Devise")).toBe(false);
            expect(disabled("Email")).toBe(true);
            expect(disabled("Marque")).toBe(true);
            setRole("salesManager");
            expect(disabled("Email")).toBe(false);
            setChannel("dealer");
            setRole("seller");
            expect(disabled("Email")).toBe(false);
        });

        it("B19 — la concession de rattachement : libre en création, réservée au chef des ventes en édition", async () => {
            await open();
            await settled(); // la liste se charge au montage : verrouillée pendant ce temps (B25)
            expect(disabled("Concession de rattachement")).toBe(false);
            cleanup();
            await open("edit");
            toggle("livrée", true);
            await settled();
            expect(disabled("Concession de rattachement")).toBe(true);
            expect(disabled("Marque")).toBe(false); // « livrée » ne fige pas le véhicule
            setRole("salesManager");
            expect(disabled("Concession de rattachement")).toBe(false);
        });

        it("B20 B24 — le n° de commande se verrouille selon le canal et le mode", async () => {
            await open("edit");
            setChannel("web");
            await settled();
            expect(disabled("N° de commande")).toBe(true);
            setChannel("dealer");
            expect(disabled("N° de commande")).toBe(false);
        });

        it("B21 — tout est verrouillé pendant l'envoi, puis relâché", async () => {
            await open("create", { latency: (operation) => (operation === "saveOrder" ? 120 : 0) });
            await fillValid();
            fireEvent.click(button("Créer la commande"));
            await waitFor(() => expect(button("Envoi…").disabled).toBe(true), { interval: 2 });
            await waitFor(() => expect(message()).toMatch(/Enregistré/), { timeout: 4000 });
            expect(disabled("Plaque")).toBe(false);
            expect(hasButton("Envoi…")).toBe(false);
        });

        it("B22 — 🐛 la vérification du n° fige les trois champs du client ensemble", async () => {
            await open("create", { latency: (operation) => (operation === "checkOrderNumber" ? 80 : 0) });
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "CMD-2001");
            await waitFor(() => expect(loading("N° de commande")).toBe(true), { interval: 2 });
            expect(disabled("Email")).toBe(true);
            expect(disabled("Téléphone")).toBe(true);
            expect(disabled("Contact")).toBe(true);
            await waitFor(() => expect(disabled("Contact")).toBe(false), { timeout: 3000 });
            expect(disabled("Email")).toBe(false);
        });

        it("B23 — numérotation automatique : attribué au montage, verrouillé, sans erreur", async () => {
            await open("create", { latency: (operation) => (operation === "nextOrderNumber" ? 60 : 0) });
            expect(loading("N° de commande")).toBe(true);
            expect(disabled("N° de commande")).toBe(true);
            await settled();
            expect(valueOf("N° de commande")).toBe("CMD-3001");
            expect(disabled("N° de commande")).toBe(true);
            expect(errorShown("N° de commande")).toBeUndefined();
        });

        it("B25 — un select est désactivé pendant le chargement de ses options", async () => {
            await open("create", { latency: (operation) => (operation === "listBrands" ? 60 : 0) });
            expect(loading("Marque")).toBe(true);
            expect(disabled("Marque")).toBe(true);
            await settled();
            expect(disabled("Marque")).toBe(false);
            expect(optionValues("Marque")).toHaveLength(3);
        });

        it("B26 — l'enfant reste verrouillé tant que le parent est vide", async () => {
            await open();
            await settled();
            expect(disabled("Modèle")).toBe(true);
            choose("Marque", "aurora");
            await settled();
            expect(disabled("Modèle")).toBe(false);
        });

        it("B27 — un select à option unique est choisi et figé", async () => {
            await open();
            await settled();
            choose("Marque", "aurora");
            await settled();
            choose("Modèle", "aurora-gt");
            await settled();
            expect(optionValues("Finition")).toHaveLength(1);
            expect(valueOf("Finition")).toBe("sport");
            expect(disabled("Finition")).toBe(true);
        });

        it.todo("B28 — ⬜ un select obligatoire ne peut pas être vidé : la vue");
    });

    // ═══════════════════════════════════════════════════════════════════════
    describe("Dépendances", () => {
        it("B29 — changer le pays vide 3 dépendants sans les toucher, et recharge 2 listes", async () => {
            await open();
            await settled();
            choose("Pays de livraison", "FR");
            await settled();
            typeInto("Code postal", "75001");
            typeInto("Ville", "Paris");
            typeInto("Plaque", "AB123CD");
            expect(optionValues("Région")).toEqual(["idf", "ara"]);

            choose("Pays de livraison", "DE");
            await settled();
            expect(valueOf("Code postal")).toBe("");
            expect(valueOf("Ville")).toBe("");
            expect(valueOf("Plaque")).toBe("");
            expect(errorShown("Code postal")).toBeUndefined();
            expect(optionValues("Région")).toEqual(["by", "be"]);
            expect(optionValues("Devise")).toEqual(["EUR"]);
        });

        it("B29 — un pays qui s'efface, ou qui arrive sur du vide, ne vide pas le code postal", async () => {
            await open();
            await settled();
            // Saisis avant le pays : le pays qui arrive ne les efface pas, mais ses listes chargent.
            typeInto("Code postal", "75001");
            typeInto("Ville", "Paris");
            typeInto("Plaque", "AB123CD");
            choose("Pays de livraison", "FR");
            await settled();
            expect(valueOf("Code postal")).toBe("75001");
            expect(valueOf("Ville")).toBe("Paris");
            expect(valueOf("Plaque")).toBe("AB-123-CD");
            expect(optionValues("Région")).toEqual(["idf", "ara"]);
            // Le pays effacé : les champs gardent ce qu'ils ont, les listes se vident.
            choose("Pays de livraison", "");
            await settled();
            expect(valueOf("Code postal")).toBe("75001");
            expect(valueOf("Ville")).toBe("Paris");
            expect(optionValues("Région")).toEqual([]);
            // D'un pays à un autre, là, ils n'ont plus de sens — et repartent non touchés.
            choose("Pays de livraison", "DE");
            await settled();
            choose("Pays de livraison", "FR");
            await settled();
            expect(valueOf("Code postal")).toBe("");
            expect(valueOf("Ville")).toBe("");
            expect(valueOf("Plaque")).toBe("");
            expect(errorShown("Code postal")).toBeUndefined();
        });

        it("B29 — 🐛 la réponse d'un pays abandonné arrive en retard : elle est ignorée", async () => {
            await open("create", { latency: (operation, argument) => (operation === "listRegions" && argument === "FR" ? 80 : 0) });
            await settled();
            choose("Pays de livraison", "FR");
            choose("Pays de livraison", "DE");
            await wait(120);
            await settled();
            expect(optionValues("Région")).toEqual(["by", "be"]);
        });

        it("B30 — le pays fixe les règles de format, et la règle est rejouée quand il change", async () => {
            await open();
            await settled();
            // Sans pays, aucun motif : quatre chiffres passent.
            typeInto("Code postal", "1200");
            await settled();
            expect(errorShown("Code postal")).toBeUndefined();

            // Le pays arrive sur une valeur déjà saisie : rien n'est vidé, la règle rejoue.
            choose("Pays de livraison", "FR");
            await settled();
            expect(errorShown("Code postal")).toBe(PostcodeValidator.FORMAT);

            // D'un pays à un autre, le code postal est vidé : plus rien à juger.
            choose("Pays de livraison", "CH");
            await settled();
            expect(valueOf("Code postal")).toBe("");
            expect(errorShown("Code postal")).toBeUndefined();
        });

        it("B60 — la plaque : sept lettres ou chiffres, quel que soit le pays", async () => {
            await open();
            await settled();
            tick("Reprise de l'ancien véhicule", true);
            typeInto("Plaque reprise", "AB-123-C");
            await settled();
            expect(errorShown("Plaque reprise")).toBe(PlateValidator.FORMAT);

            typeInto("Plaque reprise", "AB-123-CD");
            await settled();
            expect(errorShown("Plaque reprise")).toBeUndefined();
        });

        it("B31 — 🐛 parent → enfant : vidé, rechargé, et la réponse périmée ignorée", async () => {
            await open("create", { latency: (operation, argument) => (operation === "listModels" && argument === "aurora" ? 80 : 0) });
            await settled();
            choose("Marque", "aurora");
            choose("Marque", "cometa");
            await wait(120);
            await settled();
            expect(valueOf("Modèle")).toBe("");
            expect(optionValues("Modèle")).toHaveLength(3);
        });

        it("B32 — la valeur par défaut est choisie dans la liste une fois chargée, si le champ est vide", async () => {
            await open();
            await settled();
            choose("Marque", "aurora");
            await settled();
            choose("Modèle", "aurora-city");
            await settled();
            expect(valueOf("Finition")).toBe("base");
            expect(disabled("Finition")).toBe(false);
            expect(errorShown("Finition")).toBeUndefined();
        });

        it("B32 — 🐛 la réponse périmée d'une liste « puis » est ignorée : finition et verrou viennent du dernier modèle", async () => {
            await open("create", { latency: (operation, argument) => (operation === "listTrims" && argument === "aurora-city" ? 80 : 0) });
            await settled();
            choose("Marque", "aurora");
            await waitFor(() => expect(optionValues("Modèle").length).toBeGreaterThan(0));
            choose("Modèle", "aurora-city");
            choose("Modèle", "aurora-gt");
            await wait(120);
            await settled();
            expect(valueOf("Finition")).toBe("sport");
            expect(disabled("Finition")).toBe(true);
        });

        it("B33 — 🐛 la devise enregistrée n'est pas écrasée par la première option au chargement", async () => {
            await open("CMD-1002"); // CH, dont la première devise est CHF
            await settled();
            expect(optionValues("Devise")).toEqual(["CHF", "EUR"]);
            expect(valueOf("Devise")).toBe("EUR");
        });

        it("B34 — un composite alimente deux booléens, chacun chez lui", async () => {
            await open();
            await settled();
            choose("Pack d'options", "nav");
            await waitFor(() => expect(valueOf("GPS")).toBe(true));
            expect(valueOf("Toit ouvrant")).toBe(false);
            choose("Pack d'options", "full");
            await waitFor(() => expect(valueOf("Toit ouvrant")).toBe(true));
        });

        it("B34 B35 — en édition, les dérivés suivent l'enregistrement une fois les listes connues", async () => {
            await open("edit");
            await settled();
            expect(valueOf("GPS")).toBe(true); // pack « nav »
            expect(valueOf("Toit ouvrant")).toBe(false);
            expect(valueOf("Catégorie")).toBe("suv");
        });

        it("B35 — un select groupé écrit deux valeurs : la version, et sa catégorie", async () => {
            await open();
            await settled();
            choose("Version", "suv-2.0");
            await waitFor(() => expect(valueOf("Catégorie")).toBe("suv"));
            choose("Version", "city-e");
            await waitFor(() => expect(valueOf("Catégorie")).toBe("citadine"));
        });

        it("B36 — un résultat externe remplit nom, code, adresse et pays ; les dépendants du pays suivent", async () => {
            await open();
            await settled();
            typeInto("Recherche par nom", "d-3");
            await waitFor(() => expect(valueOf("Nom")).toBe("Autohaus Nord"));
            await settled();
            expect(valueOf("Code")).toBe("NOR03");
            expect(valueOf("Adresse")).toBe("3 Nordstraße, Berlin");
            expect(valueOf("Pays de livraison")).toBe("DE");
            expect(optionValues("Région")).toEqual(["by", "be"]);
        });

        it("B37 — deux champs de recherche remplissent le même ensemble, et la dernière recherche gagne", async () => {
            await open();
            await settled();
            typeInto("Recherche par code", "d-4");
            await waitFor(() => expect(valueOf("Nom")).toBe("Motor Sur"));
            await settled();
            expect(valueOf("Pays de livraison")).toBe("ES");

            // Un choix par nom après un choix par code remplace le concessionnaire.
            typeInto("Recherche par nom", "d-1");
            await waitFor(() => expect(valueOf("Nom")).toBe("Garage du Lac"));
            await settled();
            expect(valueOf("Code")).toBe("LAC01");
            expect(valueOf("Pays de livraison")).toBe("FR");
        });
    });

    // ═══════════════════════════════════════════════════════════════════════
    describe("Asynchrone", () => {
        it("B38 B39 — recherche externe : minimum de caractères, debounce, résultats normalisés, frappe jamais bloquée", async () => {
            await open();
            await settled();
            typeInto("Recherche par nom", "g");
            typeInto("Recherche par nom", "ga");
            typeInto("Recherche par nom", "gar");
            expect(loading("Recherche par nom")).toBe(true);
            expect(disabled("Recherche par nom")).toBe(false);
            await waitFor(() => expect(suggestionsOf("Recherche par nom")).toHaveLength(2));
            expect(apiCalls("searchDealers")).toBe(1);
            expect(suggestionsOf("Recherche par nom")).toContain("d-1");

            typeInto("Recherche par nom", "g");
            await waitFor(() => expect(suggestionsOf("Recherche par nom")).toHaveLength(0));
            expect(apiCalls("searchDealers")).toBe(1);
        });

        it("B40 — 🐛 soumettre fait partir le différé sans attendre ; effacer ne vide pas les champs préremplis", async () => {
            await open();
            await fillValid();
            typeInto("N° de commande", "CMD-2001");
            await submit();
            expect(message()).toMatch(/Enregistré/);
            expect(valueOf("Email")).toBe("ada@example.com");

            typeInto("N° de commande", "");
            await wait(350);
            expect(valueOf("Email")).toBe("ada@example.com");
        });

        it("B41 — 🐛 réponses dans le désordre : le dernier verdict est celui de la dernière valeur", async () => {
            await open("create", { latency: (operation, argument) => (operation === "checkOrderNumber" && argument === "CMD-1001" ? 80 : 0) });
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "CMD-1001"); // pris, lent
            typeInto("N° de commande", "CMD-2999"); // libre, rapide
            await wait(120);
            await settled();
            expect(errorShown("N° de commande")).toBeUndefined();
        });

        it("B42 — liste distante paginée avec recherche debouncée, utilisable pendant le chargement", async () => {
            await open();
            await settled();
            expect(apiCalls("listAdvisors")).toBe(1);
            typeInto("Rechercher dans l'équipe", "a");
            typeInto("Rechercher dans l'équipe", "al");
            expect(loading("Conseiller")).toBe(true);
            expect(disabled("Conseiller")).toBe(false);
            await waitFor(() => expect(optionLabels("Conseiller")).toContain("Alan"));
            expect(apiCalls("listAdvisors")).toBe(2);
        });

        it("B43 — une liste filtrée selon l'enregistrement courant : la concession ouverte par la commande n'est pas éligible", async () => {
            await open("edit");
            await settled();
            expect(optionValues("Concession de rattachement")).toEqual(["s-fr-2"]);
        });

        it("B44 — 🐛 le libellé d'une référence hors première page est chargé avec la liste", async () => {
            await open("edit"); // a-4, Linus, absent des 2 premiers
            await settled();
            expect(optionLabels("Conseiller")).toContain("Linus");
            expect(valueOf("Conseiller")).toBe("a-4");
        });

        it("B45 — 🐛 la soumission attend la vérification en vol : la référence part, et pas à vide", async () => {
            await open("create", { latency: (operation) => (operation === "getAdvisor" ? 100 : 0) });
            await fillValid();
            choose("Conseiller", "a-1");
            expect(loading("Conseiller")).toBe(true);
            await submit();
            expect(message()).toMatch(/Enregistré/);
            const payload = savedOrders()[0]?.payload;
            expect(payload !== undefined && "advisorId" in payload ? payload.advisorId : undefined).toBe("a-1");

            typeInto("Rechercher dans l'équipe", "al");
            await waitFor(() => expect(optionValues("Conseiller")).toContain("a-3"));
            choose("Conseiller", "a-3"); // inactif
            await submit();
            expect(message()).toMatch(/Refusé/);
        });

        it("B46 — vérification du n° : pris → refus, brouillon → préremplissage, libre → rien", async () => {
            await open();
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "CMD-1001");
            await waitFor(() => expect(errorShown("N° de commande")).toBe(OrderNumberValidator.TAKEN));

            typeInto("N° de commande", "CMD-2001");
            await waitFor(() => expect(valueOf("Email")).toBe("ada@example.com"));
            await settled();
            expect(errorShown("N° de commande")).toBeUndefined();
            expect(valueOf("Téléphone")).toBe("+33612345678");
            expect(valueOf("Contact")).toBe("Ada");
            expect(errorShown("Email")).toBeUndefined();
        });

        it("B47 — le préremplissage passe par-dessus la saisie, et un champ en cours de préremplissage est figé", async () => {
            await open("create", { latency: (operation) => (operation === "getDealer" ? 80 : 0) });
            toggle("Numérotation auto", false);
            await settled();
            typeInto("Email", "me@example.com");
            typeInto("N° de commande", "CMD-2001");
            await waitFor(() => expect(valueOf("Email")).toBe("ada@example.com"));

            typeInto("Recherche par nom", "d-1");
            await waitFor(() => expect(loading("Nom")).toBe(true), { interval: 2 });
            expect(disabled("Nom")).toBe(true); // figé pendant l'appel : la saisie ne peut pas le contredire
            await waitFor(() => expect(valueOf("Nom")).toBe("Garage du Lac"));
            expect(valueOf("Code")).toBe("LAC01");
        });

        it("B48 — 🐛 le préremplissage lit le résultat de la passe en cours", async () => {
            await open("create", { latency: (operation, argument) => (operation === "checkOrderNumber" && argument === "CMD-2001" ? 500 : 0) });
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "CMD-2001");
            await wait(320);
            typeInto("N° de commande", "CMD-2002");
            await waitFor(() => expect(valueOf("Contact")).toBe("Grace"));
            await wait(600);
            await settled();
            expect(valueOf("Contact")).toBe("Grace");
            expect(valueOf("Email")).toBe("grace@example.com");
        });

        it("B49 — 🐛 un seul verdict par passe", async () => {
            await open();
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "CMD-1001");
            await settled();
            expect(errorShown("N° de commande")).toBe(OrderNumberValidator.TAKEN);
        });

        it("B50 — 🐛 une erreur HTTP ne fige rien : le champ dit « non vérifié » et bloque, le formulaire rend la main", async () => {
            await open("create", { fail: (operation) => operation === "checkOrderNumber" });
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "CMD-2999");
            await settled();
            expect(loading("N° de commande")).toBe(false);
            expect(errorShown("N° de commande")).toBe(UNVERIFIED_MESSAGE);
            expect(disabled("Email")).toBe(false);
            expect(validity()).toBe("incomplet");
            expect(hasButton("Envoi…")).toBe(false);
        });

        it("B51 — 🐛 en édition, la vérification à chaque frappe : une par salve, visible, bloquante", async () => {
            await open("edit");
            await settled();
            const before = apiCalls("checkOrderNumber");
            typeInto("N° de commande", "CMD-1");
            typeInto("N° de commande", "CMD-10");
            typeInto("N° de commande", "CMD-1002");
            expect(loading("N° de commande")).toBe(true);
            await settled();
            expect(apiCalls("checkOrderNumber") - before).toBe(1);
            expect(errorShown("N° de commande")).toBe(OrderNumberValidator.TAKEN);

            typeInto("N° de commande", "CMD-1001"); // son propre numéro
            await settled();
            expect(errorShown("N° de commande")).toBeUndefined();
        });

        it("B52 — le prochain numéro est demandé au montage ; en cas d'erreur, repli silencieux sur la saisie", async () => {
            await open("create", { fail: (operation) => operation === "nextOrderNumber" });
            await settled();
            expect(valueOf("N° de commande")).toBe("");
            expect(disabled("N° de commande")).toBe(false);
            typeInto("N° de commande", "CMD-2999");
            expect(valueOf("N° de commande")).toBe("CMD-2999");
        });

        it("B53 — 🐛 une liste en erreur repasse au repos, et une remise à zéro réessaie", async () => {
            await open("create", { fail: (operation) => operation === "listBrands" });
            await settled();
            expect(loading("Marque")).toBe(false);
            expect(disabled("Marque")).toBe(false);
            expect(optionValues("Marque")).toEqual([]);
            fireEvent.click(button("Réinitialiser"));
            await settled();
            expect(apiCalls("listBrands")).toBe(2);
        });

        it("B54 — les listes sont chargées une fois au montage", async () => {
            await open();
            await settled();
            typeInto("Plaque", "AB123CD");
            choose("Pays de livraison", "FR");
            await settled();
            expect(apiCalls("listBrands")).toBe(1);
            expect(apiCalls("listOptionPacks")).toBe(1);
        });
    });

    // ═══════════════════════════════════════════════════════════════════════
    describe("Validation", () => {
        it("B55 — la validité est un verdict du formulaire, et chaque champ porte le sien", async () => {
            await open();
            await settled();
            expect(validity()).toBe("incomplet");
            await fillValid();
            expect(validity()).toBe("valide");
            expect(errorShown("N° de commande")).toBeUndefined();
        });

        it("B56 — une erreur de format ne s'exprime que sur une valeur non vide", async () => {
            await open();
            typeInto("Email", "nope");
            await settled();
            expect(errorShown("Email")).toBeDefined();
            typeInto("Email", "");
            await settled();
            expect(errorShown("Email")).toBeUndefined();
        });

        it("B57 — « requis » n'est affiché qu'une fois le champ touché", async () => {
            await open();
            await settled();
            expect(errorShown("Pays de livraison")).toBeUndefined();
            expect(validity()).toBe("incomplet"); // mais le verdict existe dès le montage
            blur("Pays de livraison");
            await waitFor(() => expect(errorShown("Pays de livraison")).toBe(REQUIRED_MESSAGE));
        });

        it("B58 B59 — un champ à trois états : vide, invalide, normalisé — la normalisation n'est pas dans la valeur", async () => {
            await open();
            await fillValid();
            typeInto("Téléphone", "");
            await settled();
            expect(errorShown("Téléphone")).toBeUndefined();
            typeInto("Téléphone", "abc");
            await settled();
            expect(errorShown("Téléphone")).toBeDefined();
            typeInto("Téléphone", "+33 6 12 34 56 78");
            await settled();
            expect(errorShown("Téléphone")).toBeUndefined();
            // Les séparateurs tombent à la saisie ; une forme internationale s'affiche telle quelle.
            expect(valueOf("Téléphone")).toBe("+33612345678");
            typeInto("Téléphone", "06 12 34 56 78");
            await settled();
            expect(errorShown("Téléphone")).toBeUndefined();
            expect(valueOf("Téléphone")).toBe("06 12 34 56 78");
            await submit();
            const payload = savedOrders()[0]?.payload;
            expect(payload !== undefined && "customer" in payload ? payload.customer.phone : undefined).toBe("+33612345678");
        });

        it("B60 B67 — stocké compact, affiché formaté, jugé sur la forme stockée", async () => {
            await open();
            await fillValid();
            typeInto("Plaque", "ab-123-cd");
            await settled();
            expect(valueOf("Plaque")).toBe("AB-123-CD");
            expect(errorShown("Plaque")).toBeUndefined();
            await submit();
            const payload = savedOrders()[0]?.payload;
            expect(payload !== undefined && "delivery" in payload ? payload.delivery.plate : undefined).toBe("AB123CD");
        });

        it("B61 — la clé de contrôle du VIN est réelle, sur un champ facultatif", async () => {
            await open();
            for (const vin of ["1HGCM82633A004352", "1M8GDM9AXKP042788"]) {
                typeInto("VIN", vin);
                await settled();
                expect(errorShown("VIN")).toBeUndefined();
            }
            typeInto("VIN", "1HGCM82634A004352");
            await settled();
            expect(errorShown("VIN")).toBeDefined();
            typeInto("VIN", "");
            await settled();
            expect(errorShown("VIN")).toBeUndefined();
        });

        it("B62 — saisie filtrée sur un jeu de caractères, 9 au plus", async () => {
            await open();
            typeInto("Plaque", "ab_123 cd!");
            expect(valueOf("Plaque")).toBe("AB-123-CD");
            typeInto("Plaque", "ab-123-cd-xyz");
            expect(valueOf("Plaque")).toBe("AB-123-CD");
        });

        it("B63 — un champ obligatoire masqué ne bloque pas ; visible, il bloque", async () => {
            await open();
            await fillValid();
            expect(validity()).toBe("valide");
            setRole("salesManager");
            expect(visible("Note interne")).toBe(true);
            await waitFor(() => expect(validity()).toBe("incomplet"));
            typeInto("Note interne", "RAS");
            await waitFor(() => expect(validity()).toBe("valide"));
        });

        it("B64 — les règles diffèrent entre création et édition, par le contexte", async () => {
            await open();
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "CMD-1001");
            await waitFor(() => expect(errorShown("N° de commande")).toBe(OrderNumberValidator.TAKEN));

            cleanup();
            await open("edit");
            await settled();
            typeInto("N° de commande", "CMD-1002");
            await waitFor(() => expect(errorShown("N° de commande")).toBe(OrderNumberValidator.TAKEN));
            typeInto("N° de commande", "CMD-1001"); // le sien
            await settled();
            expect(errorShown("N° de commande")).toBeUndefined();
        });

        it("B65 — une référence vers un conseiller inactif bloque, même sur un champ facultatif", async () => {
            await open();
            await fillValid();
            typeInto("Rechercher dans l'équipe", "al"); // Alan n'est pas dans la première page
            await waitFor(() => expect(optionValues("Conseiller")).toContain("a-3"));
            choose("Conseiller", "a-3");
            await waitFor(() => expect(errorShown("Conseiller")).toBe(AdvisorActiveValidator.INACTIVE));
            expect(validity()).toBe("incomplet");
        });

        it("B65 — un conseiller injoignable : « non vérifié », et l'envoi est impossible", async () => {
            await open("create", { fail: (operation) => operation === "getAdvisor" });
            await fillValid();
            expect(button("Créer la commande").disabled).toBe(false);
            choose("Conseiller", "a-1");
            await waitFor(() => expect(errorShown("Conseiller")).toBe(UNVERIFIED_MESSAGE));
            // Un verdict manquant est une erreur : le bouton se désactive, rien ne part.
            expect(button("Créer la commande").disabled).toBe(true);
        });

        it("B68 — 🐛 les drapeaux d'erreur sont recalculés à chaque passe", async () => {
            await open();
            toggle("Numérotation auto", false);
            await settled();
            typeInto("N° de commande", "nope");
            await settled();
            expect(errorShown("N° de commande")).toBeDefined();
            typeInto("N° de commande", "CMD-2999");
            await settled();
            expect(errorShown("N° de commande")).toBeUndefined();
        });

        it("B69 — les erreurs serveur sont rattachées au champ, et s'effacent quand il est corrigé", async () => {
            await open();
            await fillValid();
            fireEvent.click(button("Simuler un 422"));
            await waitFor(() => expect(errorShown("N° de commande")).toBe(SERVER_MESSAGE));
            expect(validity()).toBe("incomplet");

            typeInto("N° de commande", "CMD-2998");
            await waitFor(() => expect(validity()).toBe("valide"));
            expect(errorShown("N° de commande")).toBeUndefined();
        });
    });

    // ═══════════════════════════════════════════════════════════════════════
    describe("Soumission", () => {
        it("B70 — le payload est mis en forme : renommages, ids, `''` → `null`", async () => {
            await open();
            await fillValid();
            typeInto("Contact", "");
            tick("Financement", false);
            await submit();
            const payload = savedOrders()[0]?.payload;
            if (payload === undefined || !("number" in payload)) {
                throw new Error("[test] payload complet attendu");
            }
            expect(payload.number).toBe("CMD-2999");
            expect(payload.customer.contact).toBeNull();
            expect(payload.delivery.country).toBe("FR");
            expect(payload.vehicle).toMatchObject({ brand: "aurora", model: "aurora-city", gps: false });
            expect(payload.financing).toBeNull();
            expect(payload.advisorId).toBeNull();
        });

        it("B71 — un champ masqué envoie sa valeur tant qu'il est monté", async () => {
            await open();
            await fillValid();
            typeInto("Recherche par nom", "d-1");
            await waitFor(() => expect(valueOf("Code")).toBe("LAC01"));
            await settled();
            setChannel("web");
            setRole("salesManager"); // sur le web, seul le chef des ventes envoie tout
            expect(visible("Nom")).toBe(false);
            typeInto("Note interne", "RAS"); // obligatoire une fois visible (B63)
            await waitFor(() => expect(validity()).toBe("valide"));
            await submit();
            const payload = savedOrders()[0]?.payload;
            expect(payload !== undefined && "delivery" in payload ? payload.delivery.dealerCode : undefined).toBe("LAC01");
        });

        it("B73 — PATCH du seul financement pour le profil restreint du web, PUT complet sinon", async () => {
            await open("edit");
            setChannel("web");
            await settled();
            await submit("Enregistrer");
            expect(message()).toMatch(/Enregistré/);
            expect(Object.keys(savedOrders()[0]?.payload ?? {})).toEqual(["financing"]);

            setChannel("dealer");
            await submit("Enregistrer");
            expect(Object.keys(savedOrders()[1]?.payload ?? {}).length).toBeGreaterThan(2);
        });

        it.todo("B74 — ⬜ après une édition : relecture, toast, cache, navigation");

        it("B75 — 🐛 `await submit()` puis envoi : pas de transition d'état à deviner", async () => {
            await open();
            await fillValid();
            await submit();
            expect(savedOrders()).toHaveLength(1);
            expect(status()).toBe("submitted");
        });

        it("B76 — 🐛 un échec pendant la soumission ne laisse pas le formulaire désactivé", async () => {
            await open();
            await fillValid();
            // Le serveur tombe entre le remplissage et l'envoi.
            configureApi({ fail: () => true });
            typeInto("N° de commande", "CMD-2998");
            await submit();
            expect(message()).toMatch(/Refusé/);
            expect(status()).toBe("idle");
            expect(disabled("Plaque")).toBe(false);
            expect(hasButton("Envoi…")).toBe(false);
        });

        it.todo("B77 — ⬜ dialogues de confirmation enchaînés : l'app, entre `submit()` et l'envoi");

        it("B78 — 🐛 une double soumission est refusée", async () => {
            await open("create", { latency: (operation) => (operation === "saveOrder" ? 60 : 0) });
            await fillValid();
            const send = button("Créer la commande");
            fireEvent.click(send);
            fireEvent.click(send); // le bouton est déjà « Envoi… », désactivé
            await waitFor(() => expect(message()).toMatch(/Enregistré/), { timeout: 4000 });
            await wait(100);
            expect(savedOrders()).toHaveLength(1);
        });

        it.todo("B79 — ⬜ aucun suivi des modifications (`dirty`) : ni l'une ni l'autre implémentation n'en tient");

        it("B80 — 🐛 une seule source de vérité par champ : la section témoin et le champ lisent le même état", async () => {
            await open();
            await settled();
            tick("Financement", true);
            expect(valueOf("Financement")).toBe(true);
            expect(sectionHidden("Financement")).toBe(false);
            setRole("trainee");
            expect(sectionHidden("Financement")).toBe(true);
            expect(visible("Financement")).toBe(false);
        });
    });

    // ═══════════════════════════════════════════════════════════════════════
    describe("Remontage", () => {
        it("un aller-retour de mode repart de zéro : rien ne survit, et le n° est demandé une fois par ouverture en création", async () => {
            await open();
            await settled();
            expect(valueOf("N° de commande")).toBe("CMD-3001");
            typeInto("Email", "retour@example.com");
            fireEvent.click(screen.getByText("Modifier CMD-1001"));
            await waitFor(() => expect(valueOf("Email")).toBe("ada@example.com"));
            await settled();
            fireEvent.click(screen.getByText("Nouvelle commande"));
            await waitFor(() => expect(visible("Code parrainage")).toBe(true));
            await settled();
            expect(valueOf("Email")).toBe("");
            expect(valueOf("N° de commande")).toBe("CMD-3002");
            expect(apiCalls("nextOrderNumber")).toBe(2);
        });

        it("édition → Réinitialiser : le n° de commande est vide, aucun numéro n'est demandé", async () => {
            await open("edit");
            await settled();
            const before = apiCalls("nextOrderNumber"); // la page s'ouvre en création, qui en a demandé un
            fireEvent.click(button("Réinitialiser"));
            await settled();
            expect(valueOf("N° de commande")).toBe("");
            expect(apiCalls("nextOrderNumber")).toBe(before);
            expect(visible("Code parrainage")).toBe(false);
        });

        it("création → Réinitialiser : un nouveau numéro est demandé", async () => {
            await open();
            await settled();
            expect(valueOf("N° de commande")).toBe("CMD-3001");
            fireEvent.click(button("Réinitialiser"));
            await settled();
            expect(valueOf("N° de commande")).toBe("CMD-3002");
            expect(apiCalls("nextOrderNumber")).toBe(2);
        });
    });
});

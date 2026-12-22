import { useLayoutEffect, useReducer, useState } from "react";
import { DebugPortal } from "@/component/DebugPortal";
import { resetRenderCounts } from "@/component/renderCounter";
import { RenderTotal } from "@/component/RenderTotal";
import { DEFAULT_CONTEXT, loadVehicleOrderRecord, type OrderMode, serverIssues, vehicleOrderForm, type VehicleOrderRecord } from "@/form";
import {
    assignOrderNumber,
    clearOnCountryChange,
    copyGpsFromPack,
    copySunroofFromPack,
    deriveCategoryFromVersion,
    hideForTrainee,
    hideInCreate,
    hideOnWeb,
    hideUnlessSalesManager,
    hideWhenDelivered,
    hideWithoutTradeIn,
    loadAdvisorOptions,
    loadBrandOptions,
    loadChannelOptions,
    loadCountryOptions,
    loadCurrencyOptions,
    loadDealershipOptions,
    loadModelOptions,
    loadPackOptions,
    loadRegionOptions,
    loadRoleOptions,
    loadTrimOptions,
    loadVersionOptions,
    lockInEdit,
    lockInEditUnlessSalesManager,
    lockOnWeb,
    lockOnWebInCreate,
    lockOrderNumber,
    lockWhileCheckingOrder,
    lockWithoutBrand,
    lockWithoutTradeIn,
    lookupCountryFromDealer,
    lookupDealerAddress,
    lookupDealerCode,
    lookupDealerName,
    makeReadOnly,
    prefillCustomerContactFromDraft,
    prefillCustomerEmailFromDraft,
    prefillCustomerPhoneFromDraft,
    suggestDealerCodes,
    suggestDealers,
} from "@/form/behavior";
import {
    AdvisorActiveValidator,
    DebouncedOrderNumberValidator,
    EmailValidator,
    MonthlyAmountValidator,
    PhoneValidator,
    PlateValidator,
    PostcodeValidator,
    VinValidator,
} from "@/form/validator";
import { formatPhone, formatPlate, parsePhone, parsePlate, parseVin, trimValue } from "@/formatter";
import { CheckField, HiddenField, NumberField, Row, Section, SelectField, TextField, WitnessedSection } from "./field";
import { OrderActions } from "./OrderActions";
import { OrderDebug } from "./OrderDebug";

/**
 * Commande de véhicule, **slz-form** : le moteur décide.
 *
 * La page est une fonction de l'id : `create` ouvre une commande vide, un autre
 * id ouvre l'enregistrement que la coquille a chargé et **passe en props**. Le
 * formulaire est instancié avec le module (`form/FormController.ts`) ; chaque champ se déclare
 * dans le composant qui le rend, avec ses règles et ses réactions en props, et
 * la vue lit des flags. Le même JSX sert à la création et à l'édition : seul le
 * contexte change, et un champ existe en création seulement (B12).
 */
export function WithSlzPage({ id, record }: { id: string; record?: VehicleOrderRecord }) {
    const mode: OrderMode = id === "create" ? "create" : "edit";
    const isEdit = mode === "edit";
    // Les compteurs repartent de zéro à l'ouverture de la page, **avant** le
    // premier rendu des champs : un initialiseur d'état, pas un effet.
    useState(() => resetRenderCounts());

    // Les champs se sont déclarés en rendant ; avant qu'ils se montent, le
    // formulaire est ouvert et l'enregistrement posé : leurs réactions rejouent
    // sur des valeurs déjà là (B4). Ils ont rendu l'état d'avant, et leur
    // souscription ne relit le formulaire qu'après la peinture : la page écoute
    // donc le mode **avant** d'ouvrir, et l'ouverture, qui le change, la fait
    // re-rendre dans le même tour, avant la peinture. Voir « impossible de
    // semer des valeurs avant déclaration ».
    const [, rerender] = useReducer((count: number) => count + 1, 0);
    /**
     * Ouvre le formulaire dans un mode : tout repart des valeurs initiales, le mode
     * est posé, puis l'enregistrement s'il y en a un, champ par champ et `pristine`
     * (B2). Appelé dans un effet de layout : les champs sont déclarés, leurs
     * réactions rejoueront au montage sur des valeurs déjà là (B4).
     *
     * `mode` est déclaré par un `HiddenField` sans valeur initiale, et c'est le
     * premier champ du formulaire : `vehicleOrderForm.reset()` le remet donc à vide avant les
     * autres, et seulement ensuite il est posé ici. Un champ monté qui rejoue
     * pendant le `reset()` voit un mode vide, jamais le mauvais. Voir
     * « FormController.reset() en une passe ».
     */
    function openOrder(next: OrderMode, record?: VehicleOrderRecord): void {
        vehicleOrderForm.reset();
        vehicleOrderForm.get("mode")?.reset(next);
        if (record !== undefined) {
            loadVehicleOrderRecord(vehicleOrderForm, record);
        }
    }

    /**
     * « Réinitialiser » : `openOrder`, puis le n° de commande rejoue son montage
     * avec le mode en place. Pendant le `reset()` il a rejoué avec un mode vide,
     * donc sans demander de numéro ; en création, la numérotation automatique doit
     * repartir comme à l'ouverture.
     */
    function resetOrder(next: OrderMode): void {
        openOrder(next);
        vehicleOrderForm.get("orderNumber")?.reset();
    }

    useLayoutEffect(() => vehicleOrderForm.get("mode")?.listen(rerender), []);
    useLayoutEffect(() => { openOrder(mode, record); }, [mode, record]);


    return (
        <div className="oform">
            <RenderTotal />
            {/* Les champs de contexte d'abord : les réactions des champs métier les
                lisent à leur montage, et un champ est déclaré dans l'ordre du rendu.
                `mode` n'a pas de valeur initiale, voir `openOrder`. */}
            <HiddenField form="vehicle-order" name="mode" value={mode} />
            <HiddenField form="vehicle-order" name="orderId" value={record?.id ?? DEFAULT_CONTEXT.orderId} />
            {/* Le contexte d'application — rôle, canal, toggles — rendu comme
                n'importe quelle rangée de champs : chacun se déclare avec sa valeur
                de départ, les listes viennent d'une réaction, et « livrée » se
                masque en création par une réaction aussi. */}
            <div className="context-bar">
                <p className="context-bar__legend">
                    <strong>Contexte utilisateur.</strong> Mettez-vous dans la peau d'un profil : rôle, canal,
                    options de l'application. Les champs en dessous s'adaptent, c'est leurs règles qui lisent ces valeurs.
                </p>
                <SelectField form="vehicle-order" name="role" label="Rôle" initialValue={DEFAULT_CONTEXT.role} behaviors={[loadRoleOptions]} />
                <SelectField form="vehicle-order" name="channel" label="Canal" initialValue={DEFAULT_CONTEXT.channel} behaviors={[loadChannelOptions]} />
                <CheckField form="vehicle-order" name="autoNumbering" label="Numérotation auto" initialValue={DEFAULT_CONTEXT.autoNumbering} />
                <CheckField form="vehicle-order" name="tradeInEnabled" label="Toggle « reprise »" initialValue={DEFAULT_CONTEXT.tradeInEnabled} />
                <CheckField form="vehicle-order" name="delivered" label="Commande livrée" initialValue={DEFAULT_CONTEXT.delivered} behaviors={[hideInCreate]} />
            </div>

            <form className="oform__form" onSubmit={(event) => event.preventDefault()}>
                <Section title="Identification">
                    <TextField form="vehicle-order" name="orderNumber" label="N° de commande" placeholder="CMD-0000" required
                        validator={[new DebouncedOrderNumberValidator(), serverIssues.orderNumber]}
                        behaviors={[lockOnWeb, assignOrderNumber, lockOrderNumber]}
                        hint="CMD-1001 et CMD-1002 existent ; CMD-2001 et CMD-2002 sont des brouillons qui préremplissent le client" />
                    {!isEdit && (
                        <TextField form="vehicle-order" name="referralCode" label="Code parrainage" hint="Présent en création seulement"
                            behaviors={[lockOnWeb]} />
                    )}
                </Section>

                <Section title="Client">
                    <TextField form="vehicle-order" name="customerEmail" label="Email" kind="email" parse={trimValue} validator={new EmailValidator()}
                        behaviors={[lockOnWeb, prefillCustomerEmailFromDraft, lockWhileCheckingOrder]} />
                    <Row>
                        <TextField form="vehicle-order" name="customerPhone" label="Téléphone" kind="tel" placeholder="06 12 34 56 78" format={formatPhone} parse={parsePhone} validator={new PhoneValidator()}
                            behaviors={[lockOnWeb, prefillCustomerPhoneFromDraft, lockWhileCheckingOrder]} />
                        <TextField form="vehicle-order" name="customerContact" label="Contact"
                            behaviors={[lockOnWeb, prefillCustomerContactFromDraft, lockWhileCheckingOrder]} />
                    </Row>
                </Section>

                <Section title="Livraison">
                    <Row>
                        <SelectField form="vehicle-order" name="deliveryCountry" label="Pays de livraison" required
                            behaviors={[lockOnWeb, loadCountryOptions, ...lookupCountryFromDealer, lockInEdit]} />
                        <SelectField form="vehicle-order" name="deliveryRegion" label="Région" hint="Rechargée quand le pays change"
                            behaviors={[lockOnWeb, loadRegionOptions]} />
                    </Row>
                    <Row>
                        <TextField form="vehicle-order" name="postcode" label="Code postal" parse={trimValue} hint="Format selon le pays ; vidé quand le pays change"
                            validator={new PostcodeValidator()} behaviors={[lockOnWeb, clearOnCountryChange]} />
                        <TextField form="vehicle-order" name="deliveryCity" label="Ville" behaviors={[lockOnWeb, clearOnCountryChange]} />
                    </Row>
                    <TextField form="vehicle-order" name="plate" label="Plaque" placeholder="AB-123-CD"
                        format={formatPlate} parse={parsePlate}
                        validator={[new PlateValidator(), serverIssues.plate]} behaviors={[lockOnWeb, clearOnCountryChange]}
                        hint="Affichée formatée, stockée compacte, saisie filtrée" />
                </Section>

                <WitnessedSection form="vehicle-order" title="Concessionnaire livreur" witness="dealerSearch">
                    <TextField form="vehicle-order" name="dealerSearch" label="Recherche par nom" suggest placeholder="ga…"
                        behaviors={[lockOnWeb, hideForTrainee, hideOnWeb, suggestDealers]}
                        hint="Annuaire externe : 2 caractères minimum, debounce, frappe jamais bloquée" />
                    <TextField form="vehicle-order" name="dealerCodeSearch" label="Recherche par code" suggest placeholder="LA…"
                        behaviors={[lockOnWeb, hideForTrainee, hideOnWeb, suggestDealerCodes]} />
                    <Row>
                        <TextField form="vehicle-order" name="dealerName" label="Nom"
                            behaviors={[lockOnWeb, hideForTrainee, hideOnWeb, ...lookupDealerName]} />
                        <TextField form="vehicle-order" name="dealerCode" label="Code"
                            behaviors={[lockOnWeb, hideForTrainee, hideOnWeb, ...lookupDealerCode]} />
                    </Row>
                    <TextField form="vehicle-order" name="dealerAddress" label="Adresse" hint="Dérivée, lecture seule"
                        behaviors={[lockOnWeb, hideForTrainee, hideOnWeb, makeReadOnly, ...lookupDealerAddress]} />
                </WitnessedSection>

                <Section title="Véhicule">
                    <Row>
                        <SelectField form="vehicle-order" name="brand" label="Marque" required
                            behaviors={[lockOnWeb, hideForTrainee, loadBrandOptions]} />
                        <SelectField form="vehicle-order" name="model" label="Modèle" required hint="Verrouillé tant que la marque est vide"
                            behaviors={[lockOnWeb, hideForTrainee, loadModelOptions, lockWithoutBrand]} />
                    </Row>
                    <Row>
                        <SelectField form="vehicle-order" name="trim" label="Finition" hint="Par défaut la première ; figée s'il n'y en a qu'une"
                            behaviors={[lockOnWeb, hideForTrainee, loadTrimOptions]} />
                        <SelectField form="vehicle-order" name="optionPack" label="Pack d'options"
                            behaviors={[lockOnWeb, hideForTrainee, loadPackOptions]} />
                    </Row>
                    <Row>
                        <CheckField form="vehicle-order" name="gps" label="GPS" hint="Alimenté par le pack"
                            behaviors={[lockOnWeb, hideForTrainee, copyGpsFromPack]} />
                        <CheckField form="vehicle-order" name="sunroof" label="Toit ouvrant" hint="Alimenté par le pack"
                            behaviors={[lockOnWeb, hideForTrainee, copySunroofFromPack]} />
                    </Row>
                    <Row>
                        <SelectField form="vehicle-order" name="version" label="Version"
                            behaviors={[lockOnWeb, hideForTrainee, loadVersionOptions]} />
                        <TextField form="vehicle-order" name="category" label="Catégorie" hint="Dérivée de la version"
                            behaviors={[lockOnWeb, hideForTrainee, deriveCategoryFromVersion]} />
                    </Row>
                    <TextField form="vehicle-order" name="vin" label="VIN" placeholder="1HGCM82633A004352" maxLength={17} parse={parseVin} hint="17 caractères, clé de contrôle ISO 3779 en 9ᵉ position"
                        validator={new VinValidator()} behaviors={[lockOnWeb, hideForTrainee]} />
                </Section>

                <Section title="Équipe">
                    <TextField form="vehicle-order" name="advisorSearch" label="Rechercher dans l'équipe" placeholder="a…" hint="Filtre la liste ci-dessous, debouncé"
                        behaviors={[lockOnWeb, hideForTrainee]} />
                    <Row>
                        <SelectField form="vehicle-order" name="advisor" label="Conseiller" hint="Liste distante paginée ; Alan est inactif et bloque"
                            validator={new AdvisorActiveValidator()} behaviors={[lockOnWeb, hideForTrainee, loadAdvisorOptions]} />
                        <SelectField form="vehicle-order" name="dealership" label="Concession de rattachement" hint="Libre en création ; en édition, chef des ventes seulement"
                            behaviors={[lockOnWeb, hideForTrainee, lockInEditUnlessSalesManager, loadDealershipOptions]} />
                    </Row>
                </Section>

                <WitnessedSection form="vehicle-order" title="Financement" witness="financing">
                    <CheckField form="vehicle-order" name="financing" label="Financement" behaviors={[lockOnWebInCreate, hideWhenDelivered]} />
                    <Row>
                        <NumberField form="vehicle-order" name="monthlyAmount" label="Mensualité" min={0} step={10} hint="Sur le web, reste éditable sans être chef des ventes"
                            validator={new MonthlyAmountValidator()} behaviors={[lockOnWebInCreate, hideWhenDelivered]} />
                        <SelectField form="vehicle-order" name="currency" label="Devise" hint="Par défaut si vide ; jamais écrasée en édition"
                            behaviors={[lockOnWebInCreate, hideWhenDelivered, loadCurrencyOptions]} />
                    </Row>
                </WitnessedSection>

                <WitnessedSection form="vehicle-order" title="Reprise" witness="tradeIn">
                    <CheckField form="vehicle-order" name="tradeIn" label="Reprise de l'ancien véhicule"
                        behaviors={[lockOnWeb, hideForTrainee, hideWithoutTradeIn]} />
                    <TextField form="vehicle-order" name="tradeInPlate" label="Plaque reprise" format={formatPlate} parse={parsePlate}
                        validator={new PlateValidator()}
                        behaviors={[lockOnWeb, hideForTrainee, hideWithoutTradeIn, lockWithoutTradeIn]} />
                </WitnessedSection>

                <WitnessedSection form="vehicle-order" title="Interne" witness="internalNote">
                    <TextField form="vehicle-order" name="internalNote" label="Note interne" required hint="Chef des ventes seulement ; obligatoire quand visible"
                        behaviors={[lockOnWeb, hideUnlessSalesManager]} />
                </WitnessedSection>
            </form>

            <OrderActions mode={mode} onReset={() => resetOrder(mode)} />

            <DebugPortal>
                <p className="debug__caption">commande de véhicule · slz-form</p>
                <OrderDebug />
            </DebugPortal>
        </div>
    );
}

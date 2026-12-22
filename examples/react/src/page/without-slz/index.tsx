import { useLayoutEffect, useState } from "react";
import { DebugPortal } from "@/component/DebugPortal";
import { resetRenderCounts } from "@/component/renderCounter";
import { RenderTotal } from "@/component/RenderTotal";
import type { OrderMode } from "@/form/fields";
import type { VehicleOrderRecord } from "@/form/record";
import { formatPhone, formatPlate, parsePhone, parsePlate, parseVin, trimValue } from "@/formatter";
import { CheckField, NumberField, Row, Section, SelectField, TextField } from "./field";
import { OrderActions } from "./OrderActions";
import { OrderDebug } from "./OrderDebug";
import { useVehicleOrder } from "./useVehicleOrder";

/**
 * Commande de véhicule, **React pur** : `useState` et des gestionnaires, sans
 * moteur. Même page, même balisage, même API que l'onglet slz-form.
 *
 * La page est une fonction de l'id : `create` ouvre une commande vide, un autre
 * id ouvre l'enregistrement que la coquille a chargé et passe en props. Toute la
 * logique est dans `useVehicleOrder` ; les composants disposent les champs et
 * lisent des booléens. L'enregistrement est posé avant le premier affichage des
 * champs (B4) ; les effets de montage rejouent dessus (B2).
 */
export function WithoutSlzPage({ id, record }: { id: string; record?: VehicleOrderRecord }) {
    const mode: OrderMode = id === "create" ? "create" : "edit";
    const isEdit = mode === "edit";
    // Les compteurs repartent de zéro à l'ouverture de la page, **avant** le
    // premier rendu des champs : un initialiseur d'état, pas un effet.
    useState(() => resetRenderCounts());
    const order = useVehicleOrder(mode);
    const { field, contextField, loadRecord } = order;

    useLayoutEffect(() => {
        if (record !== undefined) {
            loadRecord(record);
        }
    }, [record, loadRecord]);

    return (
        <div className="oform">
            <RenderTotal />

            {/* Le contexte d'application — rôle, canal, toggles — rendu avec les
                mêmes composants que les champs : la barre reçoit des vues du hook,
                et « livrée » n'est rendue qu'en édition. */}
            <div className="context-bar">
                <p className="context-bar__legend">
                    <strong>Contexte utilisateur.</strong> Mettez-vous dans la peau d'un profil : rôle, canal,
                    options de l'application. Les champs en dessous s'adaptent, c'est leurs règles qui lisent ces valeurs.
                </p>
                <SelectField mode={mode} name="role" label="Rôle" field={contextField("role")} />
                <SelectField mode={mode} name="channel" label="Canal" field={contextField("channel")} />
                <CheckField mode={mode} name="autoNumbering" label="Numérotation auto" field={contextField("autoNumbering")} />
                <CheckField mode={mode} name="tradeInEnabled" label="Toggle « reprise »" field={contextField("tradeInEnabled")} />
                {isEdit && <CheckField mode={mode} name="delivered" label="Commande livrée" field={contextField("delivered")} />}
            </div>

            <form className="oform__form" onSubmit={(event) => event.preventDefault()}>
                <Section title="Identification">
                    <TextField mode={mode} name="orderNumber" label="N° de commande" placeholder="CMD-0000" field={field("orderNumber")}
                        hint="CMD-1001 et CMD-1002 existent ; CMD-2001 et CMD-2002 sont des brouillons qui préremplissent le client" />
                    {!isEdit && <TextField mode={mode} name="referralCode" label="Code parrainage" hint="Présent en création seulement" field={field("referralCode")} />}
                </Section>

                <Section title="Client">
                    <TextField mode={mode} name="customerEmail" label="Email" kind="email" parse={trimValue} field={field("customerEmail")} />
                    <Row>
                        <TextField mode={mode} name="customerPhone" label="Téléphone" kind="tel" placeholder="06 12 34 56 78" format={formatPhone} parse={parsePhone} field={field("customerPhone")} />
                        <TextField mode={mode} name="customerContact" label="Contact" field={field("customerContact")} />
                    </Row>
                </Section>

                <Section title="Livraison">
                    <Row>
                        <SelectField mode={mode} name="deliveryCountry" label="Pays de livraison" field={field("deliveryCountry")} />
                        <SelectField mode={mode} name="deliveryRegion" label="Région" hint="Rechargée quand le pays change" field={field("deliveryRegion")} />
                    </Row>
                    <Row>
                        <TextField mode={mode} name="postcode" label="Code postal" parse={trimValue} hint="Format selon le pays ; vidé quand le pays change" field={field("postcode")} />
                        <TextField mode={mode} name="deliveryCity" label="Ville" field={field("deliveryCity")} />
                    </Row>
                    <TextField mode={mode} name="plate" label="Plaque" placeholder="AB-123-CD" field={field("plate")}
                        format={formatPlate} parse={parsePlate}
                        hint="Affichée formatée, stockée compacte, saisie filtrée" />
                </Section>

                <Section title="Concessionnaire livreur" hidden={field("dealerSearch").hidden}>
                    <TextField mode={mode} name="dealerSearch" label="Recherche par nom" suggest placeholder="ga…" field={field("dealerSearch")}
                        hint="Annuaire externe : 2 caractères minimum, debounce, frappe jamais bloquée" />
                    <TextField mode={mode} name="dealerCodeSearch" label="Recherche par code" suggest placeholder="LA…" field={field("dealerCodeSearch")} />
                    <Row>
                        <TextField mode={mode} name="dealerName" label="Nom" field={field("dealerName")} />
                        <TextField mode={mode} name="dealerCode" label="Code" field={field("dealerCode")} />
                    </Row>
                    <TextField mode={mode} name="dealerAddress" label="Adresse" hint="Dérivée, lecture seule" field={field("dealerAddress")} />
                </Section>

                <Section title="Véhicule">
                    <Row>
                        <SelectField mode={mode} name="brand" label="Marque" field={field("brand")} />
                        <SelectField mode={mode} name="model" label="Modèle" hint="Verrouillé tant que la marque est vide" field={field("model")} />
                    </Row>
                    <Row>
                        <SelectField mode={mode} name="trim" label="Finition" hint="Par défaut la première ; figée s'il n'y en a qu'une" field={field("trim")} />
                        <SelectField mode={mode} name="optionPack" label="Pack d'options" field={field("optionPack")} />
                    </Row>
                    <Row>
                        <CheckField mode={mode} name="gps" label="GPS" hint="Alimenté par le pack" field={field("gps")} />
                        <CheckField mode={mode} name="sunroof" label="Toit ouvrant" hint="Alimenté par le pack" field={field("sunroof")} />
                    </Row>
                    <Row>
                        <SelectField mode={mode} name="version" label="Version" field={field("version")} />
                        <TextField mode={mode} name="category" label="Catégorie" hint="Dérivée de la version" field={field("category")} />
                    </Row>
                    <TextField mode={mode} name="vin" label="VIN" placeholder="1HGCM82633A004352" maxLength={17} parse={parseVin} hint="17 caractères, clé de contrôle ISO 3779 en 9ᵉ position" field={field("vin")} />
                </Section>

                <Section title="Équipe">
                    <TextField mode={mode} name="advisorSearch" label="Rechercher dans l'équipe" placeholder="a…" hint="Filtre la liste ci-dessous, debouncé" field={field("advisorSearch")} />
                    <Row>
                        <SelectField mode={mode} name="advisor" label="Conseiller" hint="Liste distante paginée ; Alan est inactif et bloque" field={field("advisor")} />
                        <SelectField mode={mode} name="dealership" label="Concession de rattachement" hint="Libre en création ; en édition, chef des ventes seulement" field={field("dealership")} />
                    </Row>
                </Section>

                <Section title="Financement" hidden={field("financing").hidden}>
                    <CheckField mode={mode} name="financing" label="Financement" field={field("financing")} />
                    <Row>
                        <NumberField mode={mode} name="monthlyAmount" label="Mensualité" min={0} step={10} hint="Sur le web, reste éditable sans être chef des ventes" field={field("monthlyAmount")} />
                        <SelectField mode={mode} name="currency" label="Devise" hint="Par défaut si vide ; jamais écrasée en édition" field={field("currency")} />
                    </Row>
                </Section>

                <Section title="Reprise" hidden={field("tradeIn").hidden}>
                    <CheckField mode={mode} name="tradeIn" label="Reprise de l'ancien véhicule" field={field("tradeIn")} />
                    <TextField mode={mode} name="tradeInPlate" label="Plaque reprise" format={formatPlate} parse={parsePlate} field={field("tradeInPlate")} />
                </Section>

                <Section title="Interne" hidden={field("internalNote").hidden}>
                    <TextField mode={mode} name="internalNote" label="Note interne" hint="Chef des ventes seulement ; obligatoire quand visible" field={field("internalNote")} />
                </Section>
            </form>

            <OrderActions order={order} />

            <DebugPortal>
                <p className="debug__caption">commande de véhicule · React pur</p>
                <OrderDebug order={order} />
            </DebugPortal>
        </div>
    );
}

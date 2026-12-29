import { useState } from "react";
import { saveOrder } from "@/api";
import { useFieldOf } from "@/form/register";
import { hooksFor } from "react-slz-form";
import { serverIssues, toVehicleOrderPatch, toVehicleOrderPayload, type OrderMode, vehicleOrderForm } from "@/form";
import { countRender } from "@/component/renderCounter";

/** La vue d'ensemble : la barre d'actions est la seule pièce, avec l'inspecteur, abonnée au formulaire entier. */
const { useForm } = hooksFor(vehicleOrderForm);

/** À la place du bouton, pour un profil qui ne peut pas enregistrer (B14). */
export const NO_RIGHTS_MESSAGE = "Vous n'avez pas les droits pour enregistrer cette commande.";

/**
 * La seule pièce abonnée au formulaire entier. `await submit()` puis envoi :
 * aucune transition d'état à deviner (B75). Sur le web, en édition, un profil
 * autre que chef des ventes n'envoie que ce qu'il peut modifier, en PATCH ; les
 * autres envoient tout, en PUT (B73). Le stagiaire n'a pas de bouton : un texte
 * le dit (B14). Le bouton est désactivé tant qu'un champ visible est en erreur.
 */
export function OrderActions({ mode, onReset }: { mode: OrderMode; onReset: () => void }) {
    const orderForm = useForm();
    const role = useFieldOf("vehicle-order", { name: "role" });
    const channel = useFieldOf("vehicle-order", { name: "channel" });
    const restricted = mode === "edit" && channel.value === "web" && role.value !== "salesManager";
    const [message, setMessage] = useState<string | null>(null);
    const renders = countRender(`with-slz:${mode}:actions`);

    const send = async () => {
        setMessage(null);
        if (!(await orderForm.submit())) {
            setMessage("Refusé : des champs sont invalides ou une vérification a échoué.");
            return;
        }
        const payload = restricted ? toVehicleOrderPatch(vehicleOrderForm) : toVehicleOrderPayload(vehicleOrderForm);
        try {
            const saved = await saveOrder(payload);
            setMessage(`Enregistré (${saved.id}) : ${JSON.stringify(payload).slice(0, 160)}…`);
        } catch {
            // Le formulaire n'est verrouillé que pendant `submitting` : rien à relâcher (B76).
            setMessage("L'envoi a échoué : le formulaire reste éditable.");
        }
    };

    /** Un 422 simulé : le serveur refuse le n° — rattaché au champ, pas à un toast (B69). */
    const rejectFromServer = () => {
        serverIssues.orderNumber.set([{ message: "Refusé par le serveur (422)", severity: "error", code: "server" }]);
        setMessage("Le serveur a répondu 422 : l'erreur est posée sur le champ.");
    };

    return (
        <div className="actions">
            <span className={`chip chip--${orderForm.hasFlag("valid") ? "valid" : "error"}`}>
                {orderForm.hasFlag("valid") ? "valide" : "incomplet"}
            </span>
            {orderForm.hasFlag("loading") && <span className="chip chip--loading">en vol</span>}
            {role.value === "trainee" ? (
                <p className="actions__notice">{NO_RIGHTS_MESSAGE}</p>
            ) : (
                <button type="button" onClick={() => void send()} disabled={orderForm.hasAny("submitting", "error")}>
                    {orderForm.hasFlag("submitting") ? "Envoi…" : mode === "create" ? "Créer la commande" : "Enregistrer"}
                </button>
            )}
            <button type="button" className="ghost" onClick={onReset}>Réinitialiser</button>
            <button type="button" className="ghost" onClick={rejectFromServer}>Simuler un 422</button>
            <span className="chip chip--renders" title="rendus de cette barre">↻ {renders}</span>
            {message && <p className="actions__message">{message}</p>}
        </div>
    );
}

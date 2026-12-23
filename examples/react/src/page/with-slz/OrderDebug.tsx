import { apiCalls } from "@/api";
import { DebugLegend } from "@/component/DebugLegend";
import { DebugErrors } from "@/component/DebugErrors";
import { DebugGraph } from "@/component/DebugGraph";
import { DebugObject } from "@/component/DebugObject";
import { DebugTabs } from "@/component/DebugTabs";
import { FlagIcons } from "@/component/FlagIcons";
import { spotField } from "@/component/spotField";
import { CONTEXT_NAMES, vehicleOrderForm } from "@/form";
import { hooksFor } from "slz-react-form";

const { useForm } = hooksFor(vehicleOrderForm);

function display(value: unknown): string {
    return value === undefined ? "—" : JSON.stringify(value);
}

const isContext = (name: string): boolean => CONTEXT_NAMES.some((context) => context === name);

/** L'inspecteur lit un seul objet : `form.snapshot`. L'onglet « Objet » le montre tel quel. */
export function OrderDebug() {
    const { snapshot } = useForm();
    /** Le graphe que le moteur a construit : chaque contrôleur connaît ce qu'il observe, behaviors et validateur confondus. */
    const edges = vehicleOrderForm.names().map((name) => ({ name, watches: vehicleOrderForm.get(name)?.dependencies() ?? [] }));
    const object = {
        name: "vehicle-order",
        status: snapshot.status,
        flags: snapshot.flags,
        values: snapshot.values,
        errors: snapshot.errors,
        failures: snapshot.failures,
        fields: snapshot.fields.map((field) => ({
            name: field.name,
            value: field.value,
            flags: field.ui.flags,
            errors: field.errors,
        })),
    };

    return (
        <>
            <div className="debug__status">
                <span className="chip">{snapshot.status}</span>
                <span className={`chip chip--${snapshot.hasFlag("valid") ? "valid" : "error"}`}>
                    {snapshot.hasFlag("valid") ? "valide" : "incomplet"}
                </span>
                <span className="chip">{snapshot.fields.length} champs</span>
                <span className="chip" data-testid="api-calls">
                    API : {apiCalls("checkOrderNumber")} n° · {apiCalls("searchDealers")} annuaire · {apiCalls("listAdvisors")} conseillers
                </span>
            </div>

            <DebugTabs tabs={[
                { id: "fields", label: "Champs", content: (
                    <table className="debug__table">
                        <thead>
                            <tr>
                                <th>champ</th>
                                <th>états</th>
                                <th>valeur</th>
                                <th>validité</th>
                                <th>message</th>
                            </tr>
                        </thead>
                        <tbody>
                            {snapshot.fields.map((field) => (
                                <tr
                                    key={field.name}
                                    className={`${isContext(field.name) ? "is-context" : field.ui.hasFlag("mounted") ? "" : "is-unmounted"} is-link`}
                                    title="Aller au champ"
                                    onClick={() => spotField(field.name)}
                                >
                                    <td>{isContext(field.name) && <span className="debug__icon" data-tip="champ de contexte" aria-label="champ de contexte">⚙</span>} {field.name}</td>
                                    <td><FlagIcons flags={field.ui.hasFlag("mounted") ? field.ui.flags : [...field.ui.flags, "unmounted"]} /></td>
                                    <td><code>{display(field.value)}</code></td>
                                    {field.ui.hasFlag("invisible") ? (
                                        <>
                                            <td><span className="chip chip--invisible">masqué</span></td>
                                            <td className="debug__errors debug__errors--muted">hors validité</td>
                                        </>
                                    ) : (
                                        <>
                                            <td><span className={`chip chip--${field.ui.validity}`}>{field.ui.validity}</span></td>
                                            <td className="debug__errors">{field.errors[0] ?? ""}</td>
                                        </>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) },
                { id: "graph", label: "Dépendances", content: <DebugGraph edges={edges} /> },
                { id: "errors", label: "Erreurs", content: <DebugErrors fields={snapshot.fields} engineErrors={vehicleOrderForm.engineErrors} /> },
                { id: "object", label: "Objet", content: <DebugObject value={object} /> },
            ]} />

            <DebugLegend />
        </>
    );
}

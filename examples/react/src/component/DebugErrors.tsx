import type { EngineError, FieldFailure } from "core-slz-form";
import { spotField } from "./spotField";

export interface FieldFailures {
    readonly name: string;
    readonly failures: readonly FieldFailure[];
}

function message(error: unknown): string {
    return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function when(at: number): string {
    return new Date(at).toLocaleTimeString();
}

/**
 * Tout ce qui a cassé, au même endroit : les **failures** des champs — un
 * chargement, un lookup, une règle qui a échoué, hors verdict —, puis les
 * erreurs du moteur — gardes violées, hooks qui ont levé — telles que
 * `form.engineErrors` les garde. `engineErrors` est un tampon qu'on lit, pas un
 * abonnement : l'onglet se rafraîchit avec le snapshot, donc une garde violée
 * seule, sans failure de champ, n'apparaît qu'au prochain rendu.
 */
export function DebugErrors({ fields, engineErrors }: { fields: readonly FieldFailures[]; engineErrors: readonly EngineError[] }) {
    const failed = fields.filter((field) => field.failures.length > 0);
    return (
        <div className="debug__errors-tab">
            <h4 className="debug__subtitle">Failures des champs</h4>
            {failed.length === 0 ? (
                <p className="debug__none">Aucune : tout ce qui a tourné a abouti.</p>
            ) : (
                <table className="debug__table">
                    <thead>
                        <tr>
                            <th>champ</th>
                            <th>source</th>
                            <th>hook</th>
                            <th>erreur</th>
                            <th>quand</th>
                        </tr>
                    </thead>
                    <tbody>
                        {failed.flatMap((field) => field.failures.map((failure, index) => (
                            <tr key={`${field.name}-${index}`}>
                                <td><button type="button" className="debug__name" onClick={() => spotField(field.name)}>{field.name}</button></td>
                                <td>{failure.scope} · {failure.source}</td>
                                <td>{failure.hook}</td>
                                <td className="debug__failure">{message(failure.error)}</td>
                                <td>{when(failure.at)}</td>
                            </tr>
                        )))}
                    </tbody>
                </table>
            )}
            <h4 className="debug__subtitle">Erreurs du moteur</h4>
            {engineErrors.length === 0 ? (
                <p className="debug__none">Aucune : pas de garde violée, pas de hook qui a levé sans être attrapé.</p>
            ) : (
                <table className="debug__table">
                    <thead>
                        <tr>
                            <th>nature</th>
                            <th>champ</th>
                            <th>règle</th>
                            <th>erreur</th>
                            <th>quand</th>
                        </tr>
                    </thead>
                    <tbody>
                        {engineErrors.map((error, index) => (
                            <tr key={index}>
                                <td>{error.scope} · {error.kind}</td>
                                <td><button type="button" className="debug__name" onClick={() => spotField(error.field)}>{error.field}</button></td>
                                <td>{error.rule ?? "—"}</td>
                                <td className="debug__failure">{message(error.error)}</td>
                                <td>{when(error.at)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}

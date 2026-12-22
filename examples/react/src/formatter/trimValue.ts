/** Ébarbe la saisie, rien d'autre : le `parse` d'un champ dont la règle juge le reste (email, code postal). */
export function trimValue(typed: string): string {
    return typed.trim();
}

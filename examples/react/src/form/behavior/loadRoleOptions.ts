import { ROLE_OPTIONS } from "../fields";
import { loadOptions } from "../orderBehaviors";

/** Les rôles de la barre de contexte, une liste statique posée comme les autres : par une réaction. */
export const loadRoleOptions = loadOptions({ field: "role", fetch: () => Promise.resolve(ROLE_OPTIONS) });

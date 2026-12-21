import { lockWhile } from "../orderBehaviors";

/** Sur le canal web, un profil autre que chef des ventes ne modifie rien en création (B17), rien sauf le financement en édition (B18). */
export const lockOnWeb = lockWhile({
    watch: ["channel", "role"],
    when: ({ channel, role }) => channel === "web" && role !== "salesManager",
});

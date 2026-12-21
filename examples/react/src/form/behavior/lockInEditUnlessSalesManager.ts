import { lockWhile } from "../orderBehaviors";

/** La concession de rattachement : libre en création, chef des ventes seulement en édition (B19). */
export const lockInEditUnlessSalesManager = lockWhile({
    watch: ["mode", "role"],
    when: ({ mode, role }) => mode === "edit" && role !== "salesManager",
});

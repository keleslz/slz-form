import { lockWhile } from "../orderBehaviors";

/** Sur le canal web, en création seulement : le financement reste éditable en édition (B18). */
export const lockOnWebInCreate = lockWhile({
    watch: ["mode", "channel", "role"],
    when: ({ mode, channel, role }) => mode === "create" && channel === "web" && role !== "salesManager",
});

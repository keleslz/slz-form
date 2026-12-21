import { listAdvisors } from "@/api";
import { loadOptions } from "../orderBehaviors";

/** Liste distante paginée, utilisable pendant le chargement ; la référence courante y figure toujours (B42, B44). */
export const loadAdvisorOptions = loadOptions({
    field: "advisor",
    watch: ["advisorSearch", "deliveryCountry"],
    debounce: 300,
    resetOnReload: false,
    pending: (state) => state.loading(),
    fetch: async ({ advisorSearch, value }) => {
        const advisors = await listAdvisors(advisorSearch ?? "", { includeId: value });
        return advisors.map((advisor) => ({ value: advisor.id, label: advisor.name, meta: advisor }));
    },
});

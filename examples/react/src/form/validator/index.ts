/**
 * Les classes de règles de la commande, plus la clé de contrôle du VIN. Un
 * validateur porte l'état de sa dernière passe : l'instance se crée **au
 * champ**, dans la vue, une par champ. Seules les règles alimentées de
 * l'extérieur — les `ExternalValidator` qui reçoivent un 422 — sont des
 * instances de module (`serverIssues.ts`).
 */
export * from "./AdvisorActiveValidator";
export * from "./DebouncedOrderNumberValidator";
export * from "./DebouncedWhenValidator";
export * from "./EmailValidator";
export * from "./MonthlyAmountValidator";
export * from "./OrderNumberValidator";
export * from "./PhoneValidator";
export * from "./PlateValidator";
export * from "./PostcodeValidator";
export * from "./VinValidator";

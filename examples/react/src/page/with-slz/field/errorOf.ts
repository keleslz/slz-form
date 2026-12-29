import type { ValidationIssue } from "core-slz-form";
import { UNVERIFIED_MESSAGE } from "./messages";

/** Le message à afficher sous un champ : le sien, sauf si le constat est « non vérifié ». */
export const errorOf = (field: { error: string | undefined; issues: readonly ValidationIssue[] }): string | undefined =>
    field.issues.some((issue) => issue.code === "unverified") ? UNVERIFIED_MESSAGE : field.error;

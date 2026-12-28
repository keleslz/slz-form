/**
 * Surface publique de `slz-form`.
 *
 * Volontairement **explicite** plutôt qu'un `export *` : tout ce qui sort d'ici
 * devient un contrat de version à la première publication. `DependencyGraph`,
 * `Lifecycle`, `FieldHost` et les helpers de `watch` sont des rouages internes
 * et n'y figurent pas.
 */

// ── erreurs du moteur ───────────────────────────────────────────────────────
export { EngineGuardError } from "./error/EngineError";
export type { EngineError } from "./error/EngineError";

// ── état de l'UI ──────────────────────────────────────────────────────────
export { BehaviorState } from "./state/BehaviorState";
export { UiState } from "./state/UiState";
export type { ActivityFlag } from "./state/ActivityFlag";
export type { AnyUiFlag } from "./state/AnyUiFlag";
export type { AvailabilityFlag } from "./state/AvailabilityFlag";
export type { BehaviorFlag } from "./state/BehaviorFlag";
export type { MarkerFlag } from "./state/MarkerFlag";
export type { UiFlag } from "./state/UiFlag";
export type { ValidityFlag } from "./state/ValidityFlag";
export { ACTIVITY_FLAGS } from "./state/ACTIVITY_FLAGS";
export { BEHAVIOR_FLAGS } from "./state/BEHAVIOR_FLAGS";
export { isReservedFlag } from "./state/isReservedFlag";
export { MARKER_FLAGS } from "./state/MARKER_FLAGS";
export { RESERVED_FLAGS } from "./state/RESERVED_FLAGS";
export { VALIDITY_FLAGS } from "./state/VALIDITY_FLAGS";

// ── validation ────────────────────────────────────────────────────────────
export { IValidator } from "./validator/IValidator";
export { Validator } from "./validator/Validator";
export { ValidationReport } from "./validator/ValidationReport";
export type { ValidationContext } from "./validator/ValidationContext";
export type { IssueMeta } from "./validator/IssueMeta";
export type { IssueSeverity } from "./validator/IssueSeverity";
export type { ValidationIssue } from "./validator/ValidationIssue";
export type { ValidationOptions } from "./validator/ValidationOptions";
export type { ValidatorListener } from "./validator/ValidatorListener";
export type { ValidatorState } from "./validator/ValidatorState";
export type { ValidatorStatus } from "./validator/ValidatorStatus";
export { DefaultValidator } from "./validator/DefaultValidator";
export { DebouncedValidator } from "./validator/DebouncedValidator";
export { ExternalValidator } from "./validator/ExternalValidator";

// ── behaviors ─────────────────────────────────────────────────────────────
export { Behavior, type WatchTargetOf } from "./behavior/Behavior";
export type { FailureHook, FieldFailure } from "./error/FieldFailure";
export type {
    BehaviorHook,
    BehaviorResult,
    FieldChanges,
    IBehavior,
    WatchTarget,
    WatchTrigger,
} from "./behavior/IBehavior";
export type { BehaviorContext } from "./behavior/BehaviorContext";

// ── champs ────────────────────────────────────────────────────────────────
export { FieldController } from "./field/FieldController";
export type { FieldParams, FieldUpdate } from "./field/FieldController";
export { FieldSnapshot } from "./field/FieldSnapshot";
export type { FieldSnapshotParams } from "./field/FieldSnapshot";
export type { FieldOption } from "./field/FieldOption";
export type { AnyFieldView, FieldView } from "./field/FieldView";
export type {
    Field,
    FieldsShape,
    MetaOf,
    OptionValue,
    OptionValueOf,
    ValueOf,
    WatchedValues,
} from "./field/Field";

// ── formulaires ───────────────────────────────────────────────────────────
export { FormController } from "./form/FormController";
export type { FieldNameOf, FormParams } from "./form/FormController";
export { FormRegister } from "./form/FormRegister";
export { FormSnapshot } from "./form/FormSnapshot";
export type { ArraySummary, FieldSummary } from "./form/FormSnapshot";
export type { FormStatus, FormView } from "./form/FormView";
export type {
    FormFlag,
    FormMarkerFlag,
    FormSubmissionFlag,
    FormValidityFlag,
} from "./form/FormFlag";

// ── listes répétables ─────────────────────────────────────────────────────
export { FieldArrayController } from "./array/FieldArrayController";
export { FieldArrayRow } from "./array/FieldArrayRow";
export type { ArrayNameOf, FieldArray, PlainNameOf, RowOf } from "./array/FieldArray";

// ── utilitaires ───────────────────────────────────────────────────────────
export { behaviorsFor, type MissingFields } from "./util/behaviorsFor";
export type { WatchReader } from "./util/WatchReader";
export { clearOn } from "./util/clearOn";
export { hideWhen } from "./util/hideWhen";
export { loadOptions } from "./util/loadOptions";
export type { LoadOptionsParams, LoadOptionsTrigger } from "./util/loadOptions";
export { lockWhile } from "./util/lockWhile";
export { lookup } from "./util/lookup";
export type { LookupParams } from "./util/lookup";
export { lockedWhilePending } from "./util/lockedWhilePending";
export { openWhilePending } from "./util/openWhilePending";
export type { PendingState } from "./util/PendingState";
export { prefill } from "./util/prefill";
export { readOnly } from "./util/readOnly";

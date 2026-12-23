/** Une icône par état d'un champ, la même dans les deux inspecteurs et dans la légende. */
export const FLAG_ICONS: readonly { readonly flag: string; readonly icon: string; readonly label: string }[] = [
    { flag: "invisible", icon: "⊘", label: "masqué" },
    { flag: "unmounted", icon: "⬚", label: "démonté : plus dans le payload" },
    { flag: "locked", icon: "🔒", label: "verrouillé" },
    { flag: "readonly", icon: "👁", label: "lecture seule" },
    { flag: "loading", icon: "⏳", label: "en vol" },
    { flag: "failed", icon: "⚠", label: "a échoué : voir l'onglet Erreurs" },
    { flag: "required", icon: "✱", label: "obligatoire" },
    { flag: "touched", icon: "✎", label: "touché" },
    { flag: "focused", icon: "◉", label: "a le focus" },
];


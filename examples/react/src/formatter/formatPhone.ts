/** `0612345678` → `06 12 34 56 78` pour une forme nationale, inchangé sinon : la forme affichée. */
export function formatPhone(stored: string): string {
    return /^0\d{9}$/.test(stored) ? stored.replace(/(\d{2})(?=\d)/g, "$1 ") : stored;
}

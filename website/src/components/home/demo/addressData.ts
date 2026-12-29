/**
 * What the simulated server knows: countries, postcodes, cities. Nothing here
 * is a rule — the rules live in the validators and behaviors of `assembleForm`.
 */

export const COUNTRIES = ["FR", "BE", "CH", "AE"] as const;
export type Country = (typeof COUNTRIES)[number];

export const ROLES = ["admin", "sales"] as const;
export type Role = (typeof ROLES)[number];

export const MODES = ["create", "edit"] as const;
export type Mode = (typeof MODES)[number];

const CITIES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
    FR: {
        "06000": ["Nice"], "13100": ["Aix-en-Provence"], "13400": ["Aubagne"], "21000": ["Dijon"], "31000": ["Toulouse"], "33000": ["Bordeaux"],
        "34000": ["Montpellier"], "35000": ["Rennes"], "38000": ["Grenoble"], "42000": ["Saint-Étienne"], "44000": ["Nantes"], "49000": ["Angers"],
        "51100": ["Reims"], "59000": ["Lille"], "67000": ["Strasbourg"], "76000": ["Rouen"], "78000": ["Versailles"], "83000": ["Toulon"],
        "92100": ["Boulogne-Billancourt"], "93200": ["Saint-Denis"], "94000": ["Créteil"],
    },
    BE: { "1000": ["Bruxelles", "Brussel"], "2000": ["Anvers", "Antwerpen"], "4000": ["Liège"], "9000": ["Gand", "Gent"] },
    CH: { "1200": ["Genève"], "8000": ["Zurich"], "1000": ["Lausanne"], "3000": ["Berne"] },
};

/** Paris, Lyon and Marseille have one postcode per district. */
const DISTRICTS: readonly (readonly [RegExp, string])[] = [
    [/^75(0[0-2]\d|116)$/, "Paris"],
    [/^6900\d$/, "Lyon"],
    [/^130[01]\d$/, "Marseille"],
];

/** The cities a postcode designates in a country; empty when nothing is known. */
export function citiesFor(country: string | undefined, postcode: string | undefined): readonly string[] {
    if (!country || !postcode) {
        return [];
    }
    const district = country === "FR" ? DISTRICTS.find(([pattern]) => pattern.test(postcode)) : undefined;
    if (district) {
        return [district[1]];
    }
    return CITIES[country]?.[postcode] ?? [];
}

/** A postcode format: the pattern, and an example to type. The wording is the view's. */
export interface PostcodeFormat {
    readonly pattern: RegExp;
    readonly example: string;
    /** Which translated hint describes this format. */
    readonly hint: "fr" | "be" | "ch" | "chStrict";
}

const FORMATS: Readonly<Record<string, PostcodeFormat>> = {
    FR: { pattern: /^\d{5}$/, example: "75001", hint: "fr" },
    BE: { pattern: /^\d{4}$/, example: "1000", hint: "be" },
    CH: { pattern: /^\d{4}$/, example: "8000", hint: "ch" },
};

/** The format a country expects on a given day — day 17 fixes the Swiss one. */
export function postcodeFormat(country: string | undefined, day: number): PostcodeFormat | null {
    if (!country) {
        return null;
    }
    if (country === "CH" && day >= 17) {
        return { pattern: /^[1-9]\d{3}$/, example: "8000", hint: "chStrict" };
    }
    return FORMATS[country] ?? null;
}

/** A server that takes a little time to answer. */
export function reply<T>(ms: number, value: T): Promise<T> {
    return new Promise((done) => {
        setTimeout(() => done(value), ms);
    });
}

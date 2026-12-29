/**
 * The code of the day, as the API tab shows it: what changed that day is
 * written in full, one parameter per line; the rest is folded. A line knows on
 * which days it is shown, how it is marked (new, removed, edited, dimmed) and
 * which fold it opens or closes.
 */

export type LineMark = "new" | "del" | "edit" | "dim" | "";

/** What the reader unfolded by hand, on top of what the day opens. */
export type Opened = ReadonlySet<string>;

export interface Line {
    readonly text: string;
    /** Shown on that day, given what the reader unfolded. */
    readonly on: (day: number, opened: Opened) => boolean;
    readonly mark: (day: number) => LineMark;
    /** The fold this line opens or closes, if any. */
    readonly fold?: string;
    /** On which side of its fold the line sits: `true` is the folded summary. */
    readonly folded: boolean;
    /** The block the line belongs to: a field, or a header declaration. */
    readonly block?: string;
}

/** A brick: the day it arrives, its rows, and if needed its edits, its departure and its folded form. */
interface Brick {
    readonly from: number;
    readonly rows: readonly string[];
    readonly folded?: string;
    readonly exists: (day: number) => boolean;
    readonly mark: (day: number) => LineMark;
}

interface BrickOptions {
    readonly to?: number;
    readonly edit?: readonly number[];
    readonly folded?: string;
}

function brick(from: number, rows: readonly string[], more: BrickOptions = {}): Brick {
    return {
        from,
        rows,
        folded: more.folded,
        exists: (day) => day >= from && (more.to === undefined || day <= more.to),
        mark: (day) => (day === from ? "new" : day === more.to ? "del" : (more.edit ?? []).includes(day) ? "edit" : ""),
    };
}

const hideWhen = (from: number, watch: string, when: string): Brick =>
    brick(from, ["hideWhen({", `  watch: ["${watch}"],`, `  when: ({ ${watch} }) => ${when},`, "}),"], { folded: `hideWhen({ watch: ["${watch}"], … }),` });

const lockInEdit = (from: number): Brick =>
    brick(from, ["lockWhile({", '  watch: ["mode", "role"],', "  when: ({ mode, role }) =>", '    mode === "edit" && role !== "admin",', "}),"], { folded: 'lockWhile({ watch: ["mode", "role"], … }),' });

const fromPostcode = (from: number, helper: string, fetcher: string): Brick =>
    brick(from, [`${helper}({`, '  field: "city",', '  watch: ["country", "postcode"],', "  fetch: ({ country, postcode }) =>", `    ${fetcher}(country, postcode),`, "}),"], { folded: `${helper}({ field: "city", … }),` });

const none = (): LineMark => "";
const dim = (): LineMark => "dim";
const always = (): boolean => true;

/** Builds the whole listing once; the day and the folds decide what is shown. */
export function buildLines(): readonly Line[] {
    const lines: Line[] = [];
    let block: string | undefined;
    const line = (text: string, on: Line["on"], mark: Line["mark"] = none, fold?: string, folded = false): void => {
        lines.push({ text, on, mark, fold, folded, block });
    };

    const write = (b: Brick, open: (day: number, opened: Opened) => boolean, indent: string, owner: string, index: string): void => {
        const fold = b.folded ? `${owner}/${index}` : undefined;
        const full = (day: number, opened: Opened): boolean => !b.folded || b.mark(day) !== "" || (fold !== undefined && opened.has(fold)) || opened.has(owner);
        b.rows.forEach((row, i) => {
            line(indent + row, (day, opened) => open(day, opened) && b.exists(day) && full(day, opened), b.mark, i === 0 ? fold : undefined);
        });
        if (b.folded) {
            line(indent + b.folded, (day, opened) => open(day, opened) && b.exists(day) && !full(day, opened), none, fold, true);
        }
    };

    const field = (name: string, from: number, settings: readonly Brick[], behaviors: readonly Brick[]): void => {
        const bricks = [...settings, ...behaviors];
        const first = behaviors.length ? Math.min(...behaviors.map((b) => b.from)) : Infinity;
        const born = (day: number): LineMark => (day === from ? "new" : "");
        const open = (day: number, opened: Opened): boolean =>
            day >= from && (day === from || opened.has(name) || bricks.some((b) => b.exists(day) && b.mark(day) !== ""));
        const listed = (day: number, opened: Opened): boolean => open(day, opened) && day >= first;
        const listBorn = (day: number): LineMark => (day === first ? "new" : "");
        block = name;
        line(`form.field("${name}", { … });`, (day, opened) => day >= from && !open(day, opened), none, name, true);
        line(`form.field("${name}", {`, open, born, name);
        settings.forEach((b, i) => write(b, open, "  ", name, `s${i}`));
        line("  behaviors: [", listed, listBorn);
        behaviors.forEach((b, i) => write(b, open, "    ", name, `b${i}`));
        line("  ],", listed, listBorn);
        line("});", open, born);
        block = undefined;
    };

    /** A header declaration: folded until asked for. */
    const setup = (id: string, folded: string, rows: readonly string[]): void => {
        block = id;
        line(folded, (_day, opened) => !opened.has(id), dim, id, true);
        rows.forEach((row, i) => line(row, (_day, opened) => opened.has(id), dim, i === 0 ? id : undefined));
        block = undefined;
    };

    setup("#helpers", "const { … } = behaviorsFor<AddressFields>();", ["const {", "  hideWhen,", "  lockWhile,", "  lockUntilValid,", "  clearOn,", "  loadOptions,", "  lookup,", "} = behaviorsFor<AddressFields>();"]);
    setup("#form", "const form = new FormController<AddressFields>({ … });", ["const form = new FormController<AddressFields>({", '  name: "address",', "});"]);
    field("role", 12, [brick(12, ["initialValue: session.role,", "behaviors: [loadRoleOptions],"])], []);
    line('form.field("mode", { initialValue: "create" });', (day) => day >= 12, (day) => (day === 12 ? "new" : ""));
    field("country", 1, [brick(2, ["required: true,"])], [brick(1, ["loadCountryOptions,"]), lockInEdit(12)]);
    field("postcode", 3, [
        brick(3, ["required: true,"]),
        brick(5, ["validator: new PostcodeValidator(),"], { edit: [10, 17] }),
    ], [
        brick(4, ['lockUntilValid({ watch: ["country"] }),'], { to: 14 }),
        hideWhen(14, "country", "!country"),
        brick(6, ['clearOn({ watch: ["country"] }),']),
        hideWhen(11, "country", 'country === "AE"'),
        lockInEdit(13),
    ]);
    field("city", 7, [brick(7, ["required: true,"])], [
        fromPostcode(8, "loadOptions", "listCities"),
        fromPostcode(9, "lookup", "onlyCity"),
        brick(18, ['clearOn({ watch: ["country"] }),']),
    ]);
    field("complement", 15, [brick(16, ["validator: new ComplementValidator(),"])], [hideWhen(19, "role", 'role !== "admin"')]);
    line("form.mount();", always, dim);

    return lines;
}

/** A piece of a line, for colouring: a string, a keyword, a call, the fold dots, or plain text. */
export interface Token {
    readonly kind: "s" | "k" | "f" | "dots" | "";
    readonly text: string;
}

const TOKEN = /("[^"]*")|\b(const|new|true)\b|\b([A-Za-z]+)(?=\(|<)|(…)/g;

export function tokenize(text: string): readonly Token[] {
    const tokens: Token[] = [];
    let last = 0;
    for (const match of text.matchAll(TOKEN)) {
        const at = match.index;
        if (at > last) {
            tokens.push({ kind: "", text: text.slice(last, at) });
        }
        const [all, string, keyword, call] = match;
        tokens.push({ kind: string ? "s" : keyword ? "k" : call ? "f" : "dots", text: all });
        last = at + all.length;
    }
    if (last < text.length) {
        tokens.push({ kind: "", text: text.slice(last) });
    }
    return tokens;
}

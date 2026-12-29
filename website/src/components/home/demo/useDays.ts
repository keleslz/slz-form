import { translate } from "@docusaurus/Translate";
import { useMemo } from "react";

/** How a brick answered the request: added, removed, or rewritten. */
export type BrickChange = "add" | "del" | "edit";

export interface Day {
    /** The product manager's words. */
    readonly brief: string;
    /** The bricks that moved that day, as they read in the API tab. */
    readonly bricks: readonly (readonly [BrickChange, string])[];
}

export const DAY_COUNT = 20;

/**
 * The scenario: twenty requests, one brick each time. English is written here,
 * French lives in `i18n/fr/code.json` under the same ids.
 */
export function useDays(): readonly Day[] {
    return useMemo(() => [
        { brief: translate({ id: "home.demo.day.1.brief", message: "I need the customer's country." }), bricks: [["add", 'form.field("country")']] },
        { brief: translate({ id: "home.demo.day.2.brief", message: "The country is required." }), bricks: [["add", "required"]] },
        { brief: translate({ id: "home.demo.day.3.brief", message: "Add the postcode, required." }), bricks: [["add", 'form.field("postcode")'], ["add", "required"]] },
        { brief: translate({ id: "home.demo.day.4.brief", message: "People type the postcode before picking the country. Block it until there is a country." }), bricks: [["add", "lockUntilValid"]] },
        { brief: translate({ id: "home.demo.day.5.brief", message: "We received “7500” for Paris. The format must follow the country." }), bricks: [["add", "new PostcodeValidator()"]] },
        { brief: translate({ id: "home.demo.day.6.brief", message: "When the country changes, start the postcode over." }), bricks: [["add", "clearOn"]] },
        { brief: translate({ id: "home.demo.day.7.brief", message: "Add the city, required." }), bricks: [["add", 'form.field("city")'], ["add", "required"]] },
        { brief: translate({ id: "home.demo.day.8.brief", message: "Suggest the city from the postcode." }), bricks: [["add", "loadOptions"]] },
        { brief: translate({ id: "home.demo.day.9.brief", message: "If only one city is possible, fill it in." }), bricks: [["add", "lookup"]] },
        { brief: translate({ id: "home.demo.day.10.brief", message: "“Invalid format” helps no one. Say how many digits we expect." }), bricks: [["edit", "PostcodeValidator"]] },
        { brief: translate({ id: "home.demo.day.11.brief", message: "We open the Emirates. No postcode there: hide it." }), bricks: [["add", "hideWhen"]] },
        { brief: translate({ id: "home.demo.day.12.brief", message: "Sales reps must not change the country of an existing address." }), bricks: [["add", "role, mode"], ["add", "lockWhile"]] },
        { brief: translate({ id: "home.demo.day.13.brief", message: "The postcode too, in edit mode." }), bricks: [["add", "lockWhile"]] },
        { brief: translate({ id: "home.demo.day.14.brief", message: "A greyed-out postcode looks like a bug. Hide it until there is a country." }), bricks: [["del", "lockUntilValid"], ["add", "hideWhen"]] },
        { brief: translate({ id: "home.demo.day.15.brief", message: "Add an optional address complement." }), bricks: [["add", 'form.field("complement")']] },
        { brief: translate({ id: "home.demo.day.16.brief", message: "The complement must fit in 60 characters." }), bricks: [["add", "new ComplementValidator()"]] },
        { brief: translate({ id: "home.demo.day.17.brief", message: "In Switzerland, a postcode never starts with 0." }), bricks: [["edit", "PostcodeValidator"]] },
        { brief: translate({ id: "home.demo.day.18.brief", message: "When the country changes, clear the city too." }), bricks: [["add", "clearOn"]] },
        { brief: translate({ id: "home.demo.day.19.brief", message: "The complement is for admins only." }), bricks: [["add", "hideWhen"]] },
        { brief: translate({ id: "home.demo.day.20.brief", message: "And round we go again 🔄" }), bricks: [] },
    ], []);
}

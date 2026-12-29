import Translate, { translate } from "@docusaurus/Translate";
import CodeBlock from "@theme/CodeBlock";
import clsx from "clsx";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import {
    BEHAVIORS,
    REACT_FIELD,
    REACT_VIEW,
    VALIDATOR_ASYNC,
    VALIDATOR_BY_COUNTRY,
    VALIDATOR_LIBRARY,
    VALIDATOR_SIMPLE,
    VANILLA_FIELD,
    VANILLA_VIEW,
} from "./implementationSamples";
import { InstallCommand } from "./InstallCommand";
import styles from "./Implementation.module.css";

type Framework = "vanilla" | "react";
type Block = "behavior" | "validator" | "view";

interface Sample {
    readonly tab: string;
    readonly note: string;
    readonly language: "ts" | "tsx";
    readonly code: string;
}

const INSTALL: Readonly<Record<Framework, string>> = {
    vanilla: "npm install core-slz-form",
    react: "npm install core-slz-form react-slz-form",
};

const BLOCKS: readonly Block[] = ["behavior", "validator", "view"];

/** Arrow keys move along a tab list, as the WAI-ARIA tabs pattern expects. */
function arrowStep(event: KeyboardEvent): number {
    if (event.key === "ArrowRight") {
        return 1;
    }
    return event.key === "ArrowLeft" ? -1 : 0;
}

function focusTab(event: KeyboardEvent<HTMLElement>, index: number): void {
    const list = event.currentTarget.parentElement;
    const tabs = list ? [...list.querySelectorAll<HTMLButtonElement>("[role=tab]:not(:disabled)")] : [];
    tabs[index]?.focus();
}

/**
 * The three blocks of a field, one framework at a time. Behaviors and
 * validators serve every framework; only the View block changes with it.
 */
export function Implementation(): ReactNode {
    const [framework, setFramework] = useState<Framework>("vanilla");
    const [block, setBlock] = useState<Block>("behavior");
    const [file, setFile] = useState(0);

    const shared = (source: string): string =>
        translate({ id: "home.impl.note.shared", message: "{source}, shared by every framework" }, { source });
    const component = translate({ id: "home.impl.note.component", message: "the component, written once" });
    const call = translate({ id: "home.impl.note.call", message: "the call, one per field" });
    const validator = shared("PostcodeValidator.ts");

    const samples: Readonly<Record<Block, readonly Sample[]>> = {
        behavior: [{ tab: "addressBehaviors.ts", note: shared("core-slz-form"), language: "ts", code: BEHAVIORS }],
        validator: [
            { tab: translate({ id: "home.impl.validator.simple", message: "Simple" }), note: validator, language: "ts", code: VALIDATOR_SIMPLE },
            { tab: translate({ id: "home.impl.validator.country", message: "By country" }), note: validator, language: "ts", code: VALIDATOR_BY_COUNTRY },
            { tab: translate({ id: "home.impl.validator.async", message: "Asynchronous" }), note: validator, language: "ts", code: VALIDATOR_ASYNC },
            { tab: translate({ id: "home.impl.validator.library", message: "With a third-party library" }), note: validator, language: "ts", code: VALIDATOR_LIBRARY },
        ],
        view: framework === "react"
            ? [
                { tab: "TextField.tsx", note: component, language: "tsx", code: REACT_FIELD },
                { tab: "AddressView.tsx", note: call, language: "tsx", code: REACT_VIEW },
            ]
            : [
                { tab: "createTextField.ts", note: component, language: "ts", code: VANILLA_FIELD },
                { tab: "addressView.ts", note: call, language: "ts", code: VANILLA_VIEW },
            ],
    };
    const blockLabels: Readonly<Record<Block, string>> = {
        behavior: translate({ id: "home.impl.block.behavior", message: "Behavior" }),
        validator: translate({ id: "home.impl.block.validator", message: "Validator" }),
        view: translate({ id: "home.impl.block.view", message: "View" }),
    };
    const files = samples[block];
    const shown = files[Math.min(file, files.length - 1)];

    const pickFramework = (next: Framework): void => {
        // A new framework starts over from the first block.
        if (next !== framework) {
            setBlock("behavior");
            setFile(0);
        }
        setFramework(next);
    };
    const pickBlock = (next: Block): void => {
        setBlock(next);
        setFile(0);
    };
    const frameworks: readonly Framework[] = ["vanilla", "react"];

    return (
        <section className={styles.section} aria-labelledby="implementation">
            <div className={styles.statement}>
                <h2 id="implementation">
                    <Translate
                        id="home.impl.title"
                        values={{
                            view: <span className={clsx(styles.chip, styles.chipView)}>{blockLabels.view}</span>,
                            validator: <span className={clsx(styles.chip, styles.chipValidator)}>{blockLabels.validator}</span>,
                            behavior: <span className={clsx(styles.chip, styles.chipBehavior)}>{blockLabels.behavior}</span>,
                        }}
                    >
                        {"Fields made of 3 blocks: {view}, {validator} and {behavior}"}
                    </Translate>
                </h2>
                <InstallCommand command={INSTALL[framework]} />
            </div>

            <div className={styles.card}>
                <div className={styles.bar}>
                    <span className={styles.lights} aria-hidden="true">
                        <span className={clsx(styles.light, styles.close)} />
                        <span className={clsx(styles.light, styles.reduce)} />
                        <span className={clsx(styles.light, styles.expand)} />
                    </span>
                    <div className={styles.frameworks} role="tablist" aria-label={translate({ id: "home.impl.frameworks", message: "Framework" })}>
                        {frameworks.map((value, i) => (
                            <button
                                key={value}
                                type="button"
                                role="tab"
                                className={clsx(styles.fw, framework === value && styles.fwOn)}
                                aria-selected={framework === value}
                                tabIndex={framework === value ? 0 : -1}
                                onClick={() => pickFramework(value)}
                                onKeyDown={(event) => {
                                    const step = arrowStep(event);
                                    if (step) {
                                        event.preventDefault();
                                        const next = (i + step + frameworks.length) % frameworks.length;
                                        pickFramework(frameworks[next]);
                                        focusTab(event, next);
                                    }
                                }}
                            >
                                {value === "react" ? "React" : "Vanilla JS"}
                            </button>
                        ))}
                        {["Angular", "Vue"].map((name) => (
                            <button key={name} type="button" role="tab" className={styles.fw} aria-selected={false} tabIndex={-1} disabled>
                                {name} <span className={styles.soon}>{translate({ id: "home.impl.soon", message: "coming soon" })}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className={styles.blocks} role="tablist" aria-label={translate({ id: "home.impl.blocks", message: "Block" })}>
                    {BLOCKS.map((value, i) => (
                        <button
                            key={value}
                            type="button"
                            role="tab"
                            className={clsx(styles.block, block === value && styles.blockOn)}
                            aria-selected={block === value}
                            tabIndex={block === value ? 0 : -1}
                            onClick={() => pickBlock(value)}
                            onKeyDown={(event) => {
                                const step = arrowStep(event);
                                if (step) {
                                    event.preventDefault();
                                    const next = (i + step + BLOCKS.length) % BLOCKS.length;
                                    pickBlock(BLOCKS[next]);
                                    focusTab(event, next);
                                }
                            }}
                        >
                            {blockLabels[value]}
                        </button>
                    ))}
                </div>

                <div className={styles.panel}>
                    <div className={styles.files}>
                        <div className={styles.tabs} role="tablist" aria-label={translate({ id: "home.impl.files", message: "File" })}>
                            {files.map((sample, i) => (
                                <button
                                    key={sample.tab}
                                    type="button"
                                    role="tab"
                                    className={clsx(styles.file, sample === shown && styles.fileOn)}
                                    aria-selected={sample === shown}
                                    tabIndex={sample === shown ? 0 : -1}
                                    onClick={() => setFile(i)}
                                    onKeyDown={(event) => {
                                        const step = arrowStep(event);
                                        if (step) {
                                            event.preventDefault();
                                            const next = (i + step + files.length) % files.length;
                                            setFile(next);
                                            focusTab(event, next);
                                        }
                                    }}
                                >
                                    {sample.tab}
                                </button>
                            ))}
                        </div>
                        <span className={styles.note}>{shown.note}</span>
                    </div>
                    <div className={styles.stack} role="tabpanel">
                        <CodeBlock key={`${framework}-${block}-${shown.tab}`} language={shown.language}>{shown.code}</CodeBlock>
                    </div>
                </div>
            </div>
        </section>
    );
}

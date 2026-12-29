import Link from "@docusaurus/Link";
import Translate from "@docusaurus/Translate";
import type { ReactNode } from "react";
import styles from "./Hero.module.css";

/** The promise in one line, and the two ways in: learn, or look things up. */
export function Hero(): ReactNode {
    return (
        <header className={styles.hero}>
            <div className={`container ${styles.center}`}>
                <p className={styles.eyebrow}>slz-form</p>
                <h1 className={styles.title}>
                    <Translate id="home.hero.title">Forms that grow without tying your brain in knots.</Translate>
                </h1>
                <p className={styles.lead}>
                    <Translate
                        id="home.hero.lead"
                        values={{ big: <strong><Translate id="home.hero.lead.big">big</Translate></strong> }}
                    >
                        {"The engine for {big} and small forms."}
                    </Translate>
                </p>
                <div className={styles.actions}>
                    <Link className="button button--primary button--lg" to="/docs/getting-started/first-form">
                        <Translate id="home.hero.start">Get started</Translate>
                    </Link>
                    <Link className={`button button--lg ${styles.ghost}`} to="/docs/reference/core-slz-form">
                        <Translate id="home.hero.api">API documentation</Translate>
                    </Link>
                </div>
            </div>
        </header>
    );
}

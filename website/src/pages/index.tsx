import { translate } from "@docusaurus/Translate";
import Layout from "@theme/Layout";
import type { ReactNode } from "react";
import { Hero } from "../components/home/Hero";
import { Implementation } from "../components/home/Implementation";
import { Playground } from "../components/home/demo/Playground";
import styles from "./index.module.css";

/**
 * The home page shows before it tells: a form growing for twenty days under
 * the real engine, then the three blocks every field is made of.
 */
export default function Home(): ReactNode {
    return (
        <Layout
            title={translate({ id: "home.title", message: "Forms that grow" })}
            description={translate({ id: "home.tagline", message: "A flag-driven, framework-agnostic form engine" })}
        >
            <Hero />
            <main className={`container ${styles.main}`}>
                <Playground />
                <Implementation />
            </main>
        </Layout>
    );
}

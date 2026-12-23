# `component/` — ce que les deux onglets partagent

Tout ce qui est ici est écrit **une fois** pour toute l'application et ne
connaît ni le moteur ni un formulaire précis.

- `OutlinedFieldShell` — l'enveloppe d'un champ : libellé dans l'encoche,
  indication, erreur, badges, compteur de rendus. Elle reçoit des booléens et
  des chaînes ; le contrôle natif est rendu par le composant de champ de
  chaque onglet.
- `Tabs`, `DebugOverlay` — la coquille et son tiroir d'inspection.
- `DebugPortal`, `debugDrawerBody` — le corps du tiroir est un nœud DOM créé
  une fois ; chaque page y envoie son inspecteur par un portail, sans que le
  tiroir ne se remonte ni ne rende la page.
- `DebugTabs`, `DebugObject`, `DebugGraph`, `DebugErrors`, `DebugLegend` — les sous-onglets de
  l'inspecteur : la liste des champs, l'objet brut, les dépendances, la légende.
- `FlagIcons`, `flagIconTable` — un pictogramme par état, avec sa tooltip.
- `renderCounter`, `RenderTotal` — les compteurs de rendus, hors de l'état React.
- `spotField` — fait défiler jusqu'au champ cliqué dans l'inspecteur et le
  surligne un instant.
- `outlined.css` — le style des champs, des sections et de la barre de
  contexte.

Les composants de champ, eux, sont dans chaque onglet : `page/with-slz/field/`
parle au moteur, `page/without-slz/field/` reçoit une vue du hook. Même API côté
JSX, même rendu ; c'est le script e2e qui garantit qu'ils restent identiques.

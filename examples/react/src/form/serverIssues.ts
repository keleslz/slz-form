import { ExternalValidator } from "core-slz-form";

/**
 * Les constats que le serveur renvoie **après** l'envoi — un 422 « ce numéro
 * est refusé » — rattachés au champ qu'ils concernent au lieu d'un toast (B69).
 *
 * Un `ExternalValidator` est une règle qu'on alimente de l'extérieur : posée
 * sur le champ comme n'importe quelle règle, elle ne juge rien tant qu'on ne
 * lui a rien donné, publie le constat reçu, et l'efface à la prochaine saisie.
 * Le constat compte dans le verdict du formulaire : le bouton se grise, le
 * debugger le voit, et personne n'a eu à tenir un état « erreur serveur » à
 * côté du champ. Une instance par champ, partagée entre la vue qui la pose et
 * l'envoi qui l'alimente.
 */
export const serverIssues = {
    orderNumber: new ExternalValidator<string>(),
    plate: new ExternalValidator<string>(),
};

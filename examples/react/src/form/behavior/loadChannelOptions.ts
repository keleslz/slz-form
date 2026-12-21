import { CHANNEL_OPTIONS } from "../fields";
import { loadOptions } from "../orderBehaviors";

/** Les canaux de la barre de contexte, une liste statique posée comme les autres : par une réaction. */
export const loadChannelOptions = loadOptions({ field: "channel", fetch: () => Promise.resolve(CHANNEL_OPTIONS) });

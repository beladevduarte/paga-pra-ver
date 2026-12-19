import type { Caso } from "../src/motor/tipos.ts";
import { golpes } from "./golpes.ts";
import { legitimos } from "./legitimos.ts";

export { golpes, legitimos };
export const casos: Caso[] = [...golpes, ...legitimos];

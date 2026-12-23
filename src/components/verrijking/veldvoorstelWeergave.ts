// Gegevens voor de lijst met voorgestelde nieuwe velden (server): namen van de marktpartijen en labels van de partnertypes.
import { ROL_LABEL } from "@/lib/format";
import type { Database, VeldVoorstel } from "@/lib/domain/types";
import type { VeldvoorstelWeergave } from "./VeldvoorstellenLijst";

export function veldvoorstelWeergave(db: Database, lijst: VeldVoorstel[]): VeldvoorstelWeergave[] {
  const namen = new Map(db.partners.map((p) => [p.id, p.naam]));
  return lijst.map((v) => ({
    ...v,
    partnerNamen: Object.fromEntries(Array.from(new Set(v.waarden.map((w) => w.partnerId))).map((id) => [id, namen.get(id) ?? id])),
    rolLabels: v.rollen.map((r) => ROL_LABEL[r])
  }));
}

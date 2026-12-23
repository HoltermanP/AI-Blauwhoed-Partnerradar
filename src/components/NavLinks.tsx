"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CloudDownload, Database, Menu, Network, Search, Settings, ShieldCheck, Target, X, type LucideIcon } from "lucide-react";

/**
 * Hoofdnavigatie als zijbalk: onderdelen met icoon; het actieve onderdeel klapt open met zijn subpagina's.
 * Bovenaan de hoofdpagina (/): zoeken, filteren en matchen van marktpartijen en projecten op één pagina, met daaronder
 * de overige overzichten van marktpartijen en projecten. Alle bestaande adressen blijven bestaan. Een subpagina is actief voor zijn eigen adres en alles daaronder
 * (bijv. /partners/123), plus de paden in `ook`. Op een smal scherm schuift de zijbalk in via de menuknop.
 */
type Sub = { href: string; label: string; ook?: string[]; beheerder?: boolean; teller?: string };
type Groep = { label: string; icoon: LucideIcon; subs: Sub[]; beheerder?: boolean };

/** Pseudo-pad voor de hoofdpagina in de weergave Projectmatching (een gekozen project of ?weergave=projectmatching). */
const PROJECTMATCHING = "/#projectmatching";

const GROEPEN: Groep[] = [
  {
    label: "Marktpartijen",
    icoon: Search,
    subs: [
      // De dossiers (/partners/<id>) horen bij de hoofdpagina; de oude lijstadressen verwijzen ernaar door.
      // US-01: chatbot en tabel marktpartijen op één pagina; het oude tabeladres verwijst hierheen door.
      { href: "/", label: "Marktpartijen", ook: ["/partners", "/zoeken", "/chat", "/partners/factoren"] },
      { href: "/kaart", label: "Kaart" }
    ]
  },
  {
    label: "Projectmatching",
    icoon: Target,
    subs: [
      // Op de hoofdpagina met ?weergave=projectmatching (of een gekozen project); zie `padSleutel`.
      { href: "/?weergave=projectmatching", label: "Projectmatching", ook: [PROJECTMATCHING, "/projecten"] },
      { href: "/evaluaties", label: "Evaluaties" }
    ]
  },
  { label: "Verbanden", icoon: Network, subs: [{ href: "/verbanden", label: "Verbanden" }] },
  {
    label: "Ophalen",
    icoon: CloudDownload,
    subs: [
      // US-02: verrijken en nieuwe marktpartijen zoeken op één pagina; /discovery verwijst hierheen door.
      { href: "/verrijking", label: "Verrijken", teller: "voorstellen", ook: ["/discovery"] },
      { href: "/importeren", label: "Importeren" }
    ]
  },
  {
    label: "Kwaliteit",
    icoon: ShieldCheck,
    subs: [
      { href: "/datakwaliteit", label: "Datakwaliteit" },
      // Vrijgave van AI-voorstellen is voorbehouden aan de beheerder (US-54/65).
      { href: "/vrijgave", label: "Vrijgave", beheerder: true, teller: "vrijgave" }
    ]
  },
  { label: "Database", icoon: Database, beheerder: true, subs: [{ href: "/database", label: "Database" }] },
  {
    label: "Beheer",
    icoon: Settings,
    subs: [
      { href: "/beheer", label: "Instellingen" },
      { href: "/beheer/ophalen", label: "Instellingen ophalen" },
      { href: "/factoren", label: "Kenmerken", ook: ["/beheer/factoren"] },
      // US-04/US-05: alle datavelden met de instelling Essentieel, en voorgestelde nieuwe velden.
      { href: "/beheer/datavelden", label: "Datavelden", beheerder: true, teller: "velden" },
      { href: "/beheer/blauwdruk-data", label: "Kernprofiel", ook: ["/beheer/goudstandaard"] },
      { href: "/beheer/gewichten", label: "Gewichten" },
      { href: "/beheer/gebruikers", label: "Gebruikers" },
      { href: "/beheer/verbruik", label: "AI-verbruik" },
      { href: "/beheer/audit", label: "Auditlog" },
      { href: "/privacy", label: "Privacy" }
    ]
  }
];

const past = (pad: string, href: string) => pad === href || pad.startsWith(`${href}/`);

/** De best passende subpagina (langste overeenkomst) voor het huidige pad. */
function actief(pad: string, groepen: Groep[]) {
  let beste: { groep: Groep; sub: Sub; lengte: number } | null = null;
  for (const groep of groepen)
    for (const sub of groep.subs)
      for (const href of [sub.href, ...(sub.ook ?? [])])
        if (past(pad, href) && (!beste || href.length > beste.lengte)) beste = { groep, sub, lengte: href.length };
  return beste;
}

export type Tellers = Partial<Record<"voorstellen" | "kandidaten" | "vrijgave" | "velden", number>>;

export default function Zijbalk({ beheerder = false, tellers = {}, gebruiker, omgeving }: { beheerder?: boolean; tellers?: Tellers; gebruiker: ReactNode; omgeving?: ReactNode }) {
  const werkelijkPad = usePathname();
  const sp = useSearchParams();
  const pad = werkelijkPad === "/" && (sp.get("project") || sp.get("weergave") === "projectmatching") ? PROJECTMATCHING : werkelijkPad;
  // Het uitschuifmenu (telefoon) is open voor het pad waarop het geopend is: na navigeren is het vanzelf weer dicht.
  const [openOp, setOpenOp] = useState<string | null>(null);
  const open = openOp === pad;
  const setOpen = (aan: boolean) => setOpenOp(aan ? pad : null);
  const groepen = GROEPEN.filter((g) => beheerder || !g.beheerder)
    .map((g) => ({ ...g, subs: g.subs.filter((s) => beheerder || !s.beheerder) }))
    .filter((g) => g.subs.length);
  const huidig = actief(pad, groepen);
  const teller = (s: Sub) => (s.teller ? tellers[s.teller as keyof Tellers] ?? 0 : 0);

  return (
    <>
      <div className="mobielBalk">
        <button type="button" className="menuKnop" aria-label="Menu openen" aria-expanded={open} onClick={() => setOpen(true)}>
          <Menu size={22} />
        </button>
        <Link href="/" className="mobielMerk" aria-label="Blauwhoed Marktradar">
          <img src="/brand/logo.png" alt="Blauwhoed" width={150} height={16} />
        </Link>
      </div>
      {open ? <div className="zijbalkScherm" onClick={() => setOpen(false)} aria-hidden="true" /> : null}
      <aside className={`zijbalk${open ? " open" : ""}`} aria-label="Hoofdmenu">
        <div className="zijbalkKop">
          <Link href="/" className="zijbalkMerk" aria-label="Blauwhoed Marktradar">
            <img src="/brand/logo.png" alt="Blauwhoed" width={160} height={17} />
            <span>Marktradar</span>
          </Link>
          <button type="button" className="menuKnop sluit" aria-label="Menu sluiten" onClick={() => setOpen(false)}>
            <X size={20} />
          </button>
        </div>
        <nav className="zijbalkNav">
          {groepen.map((g) => {
            const isActief = huidig?.groep.label === g.label;
            const Icoon = g.icoon;
            const totaal = g.subs.reduce((n, s) => n + teller(s), 0);
            return (
              <div key={g.label} className={`navGroep${isActief ? " actief" : ""}`}>
                <Link href={g.subs[0].href} className="navHoofd" aria-current={isActief && g.subs.length === 1 ? "page" : undefined}>
                  <Icoon size={18} strokeWidth={2} />
                  <span>{g.label}</span>
                  {!isActief && totaal ? <em className="navTeller">{totaal}</em> : null}
                </Link>
                {isActief && g.subs.length > 1 ? (
                  <div className="navSubs">
                    {g.subs.map((s) => (
                      <Link key={s.href} href={s.href} className={s === huidig?.sub ? "active" : ""} aria-current={s === huidig?.sub ? "page" : undefined}>
                        <span>{s.label}</span>
                        {teller(s) ? <em className="navTeller">{teller(s)}</em> : null}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>
        <div className="zijbalkVoet">
          {omgeving}
          {gebruiker}
        </div>
      </aside>
    </>
  );
}

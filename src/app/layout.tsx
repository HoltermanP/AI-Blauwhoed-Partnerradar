import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import Zijbalk, { type Tellers } from "@/components/NavLinks";
import { getDb } from "@/lib/store";
import RolWisselaar from "@/components/RolWisselaar";
import TabelLabels from "@/components/TabelLabels";
import { DEMO_GEBRUIKERS, GEBRUIKERSROL_LABEL, huidigeGebruiker } from "@/lib/auth";
import { authGeconfigureerd, demoModus } from "@/clerk";
import { ClerkProvider } from "@clerk/nextjs";
import { nlNL } from "@clerk/localizations";
import UitlogKnop from "@/components/UitlogKnop";
import { headers } from "next/headers";
import { Suspense } from "react";
import { bepaalOmgeving, databaseAanduiding, OMGEVING_LABEL } from "@/lib/domain/omgeving";

// De Nederlandse vertaling van Clerk heeft foute wachtwoordmeldingen (vaste "8 tekens" en altijd "speciaal teken").
// Deze teksten volgen de echte regels van de Clerk-instance, net als de Engelse standaard.
const CLERK_NL = {
  ...nlNL,
  unstable__errors: {
    ...nlNL.unstable__errors,
    form_password_length_too_short: "Het wachtwoord is te kort.",
    passwordComplexity: {
      sentencePrefix: "Je wachtwoord moet bestaan uit",
      minimumLength: "{{length}} of meer tekens",
      maximumLength: "minder dan {{length}} tekens",
      requireLowercase: "een kleine letter",
      requireUppercase: "een hoofdletter",
      requireNumbers: "een cijfer",
      requireSpecialCharacter: "een speciaal teken"
    }
  }
};

export function generateMetadata(): Metadata {
  const omgeving = bepaalOmgeving();
  const productie = omgeving === "productie";
  return {
    title: productie ? "Blauwhoed Marktradar" : `[${OMGEVING_LABEL[omgeving]}] Blauwhoed Marktradar`,
    description: "Blauwhoed Marktradar: kenmerkenmodel, uitlegbare matching, historie als bewijs, nieuwe marktpartijen zoeken en teamsamenstelling.",
    // Test- en acceptatieomgevingen horen niet in zoekmachines.
    ...(productie ? {} : { robots: { index: false, follow: false } })
  };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // De inlogpagina draait zonder sessie; alle andere pagina's worden door src/proxy.ts afgeschermd.
  const pad = (await headers()).get("x-pr-pad") ?? "";
  const opInlogpagina = pad.startsWith("/inloggen") || pad.startsWith("/registreren");
  const gebruiker = opInlogpagina ? null : await huidigeGebruiker();
  const demo = demoModus();
  const omgeving = bepaalOmgeving();
  // Tellers in het menu: openstaand werk (de database staat in het geheugen, dit kost niets extra).
  let tellers: Tellers = {};
  if (gebruiker) {
    const db = await getDb();
    tellers = {
      // Verrijken (US-02): open waardevoorstellen, nieuwe kandidaten en voorgestelde nieuwe velden samen.
      voorstellen: db.verrijkingsvoorstellen.filter((v) => v.status === "open").length + db.kandidaten.filter((k) => k.status === "nieuw").length + (db.veldvoorstellen ?? []).filter((v) => v.status === "open").length,
      kandidaten: db.kandidaten.filter((k) => k.status === "nieuw").length,
      velden: (db.veldvoorstellen ?? []).filter((v) => v.status === "open").length,
      vrijgave: db.partners.filter((p) => p.status === "concept").length + db.evaluaties.filter((e) => e.status === "ingediend").length
    };
  }
  const pagina = (
    <html lang="nl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@300;400;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className={gebruiker ? "appShell" : "appShell zonderMenu"}>
          {gebruiker ? (
            <Suspense fallback={null}>
            <Zijbalk
              beheerder={gebruiker.rol === "beheerder"}
              tellers={tellers}
              gebruiker={
                demo ? (
                  <RolWisselaar gebruikers={DEMO_GEBRUIKERS} huidig={gebruiker} />
                ) : (
                  <div className="gebruikerMenu">
                    <span title={gebruiker.email}>
                      <b>{gebruiker.naam}</b>
                      <small>{GEBRUIKERSROL_LABEL[gebruiker.rol]}</small>
                    </span>
                    <UitlogKnop klein />
                  </div>
                )
              }
            />
            </Suspense>
          ) : null}
          <div className="appInhoud">
            {omgeving !== "productie" ? (
              <div className={`omgevingBalk omgeving-${omgeving}`} role="note">
                <b>{OMGEVING_LABEL[omgeving]}omgeving</b>
                <span>Niet de echte Marktradar: wijzigingen hier komen niet in productie.</span>
                <span className="omgevingDb">database: {databaseAanduiding(process.env.DATABASE_URL)}</span>
              </div>
            ) : null}
            <main className="pagina">{children}</main>
            <footer className="voet">
              <span>AI legt uit, AI beslist niet. Prospects komen nooit zonder menselijke goedkeuring in een advies.</span>
              <span>
                Alleen bedrijfsgegevens, geen contactpersonen · <Link href="/privacy">Verwerking en privacy</Link> · <a href="https://www.blauwhoed.nl" target="_blank" rel="noreferrer">blauwhoed.nl</a>
              </span>
            </footer>
          </div>
        </div>
        <TabelLabels />
      </body>
    </html>
  );
  // Zonder Clerk-sleutels (lokaal/demo) werkt de app zonder provider.
  return authGeconfigureerd() && !demo ? (
    <ClerkProvider localization={CLERK_NL} signInUrl="/inloggen" signUpUrl="/registreren" signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
      {pagina}
    </ClerkProvider>
  ) : (
    pagina
  );
}

// US-64: inlogpagina (Clerk). Alleen medewerkers van Blauwhoed (toegestane e-maildomeinen) krijgen toegang; die regel staat
// in Clerk (Restrictions → Allowlist) én in de app (src/lib/sessie.ts).
import { redirect } from "next/navigation";
import { SignIn } from "@clerk/nextjs";
import { authGeconfigureerd, demoModus, toegestaneDomeinen } from "@/clerk";
import { Kaart, Melding } from "@/components/ui";
import UitlogKnop from "@/components/UitlogKnop";

const FOUTEN: Record<string, string> = {
  domein: "Dit account hoort niet bij een toegestaan e-maildomein. Alleen medewerkers van Blauwhoed hebben toegang.",
  geblokkeerd: "Uw account is door een beheerder gedeactiveerd. Neem contact op met de beheerder van het Marktradar."
};

export default async function InlogPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (demoModus()) redirect("/");
  const fout = sp.fout ? FOUTEN[sp.fout] ?? "Inloggen is niet gelukt. Probeer het opnieuw." : null;
  return (
    <div className="inlogPagina">
      <Kaart titel="Inloggen">
        <p>De Marktradar is alleen toegankelijk voor medewerkers van Blauwhoed ({toegestaneDomeinen().map((d) => `@${d}`).join(", ")}).</p>
        {fout ? <Melding soort="fout">{fout}</Melding> : null}
        {!authGeconfigureerd() ? (
          <Melding soort="waarschuwing">
            Inloggen is nog niet geconfigureerd. Stel NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY en CLERK_SECRET_KEY in (zie README). Tot die tijd is de applicatie afgesloten.
          </Melding>
        ) : sp.fout ? (
          // Wel bij Clerk ingelogd, maar niet toegelaten: niet opnieuw het inlogformulier tonen (dat stuurt door naar /), maar uitloggen.
          <UitlogKnop label="Uitloggen en met een ander account inloggen" />
        ) : (
          <SignIn routing="path" path="/inloggen" signUpUrl="/registreren" fallbackRedirectUrl="/" />
        )}
      </Kaart>
    </div>
  );
}

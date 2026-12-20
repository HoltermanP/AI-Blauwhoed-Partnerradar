// US-64: account aanmaken (Clerk). Wie zich mag registreren bepaalt de allowlist in Clerk (Restrictions) en de domeinregel in de app.
import { redirect } from "next/navigation";
import { SignUp } from "@clerk/nextjs";
import { authGeconfigureerd, demoModus, toegestaneDomeinen } from "@/clerk";
import { Kaart } from "@/components/ui";

export default function RegistreerPagina() {
  if (demoModus() || !authGeconfigureerd()) redirect("/inloggen");
  return (
    <div className="inlogPagina">
      <Kaart titel="Account aanmaken">
        <p>Alleen voor medewerkers van Blauwhoed ({toegestaneDomeinen().map((d) => `@${d}`).join(", ")}).</p>
        <SignUp routing="path" path="/registreren" signInUrl="/inloggen" fallbackRedirectUrl="/" />
      </Kaart>
    </div>
  );
}

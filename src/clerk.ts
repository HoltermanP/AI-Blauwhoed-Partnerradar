// US-64: inloggen via Clerk. Deze module bevat alleen configuratiecontrole en de domeinregel, en importeert bewust niets
// uit de store, zodat hij ook in src/proxy.ts bruikbaar is. Gebruikers en rollen staan in de eigen database (src/lib/sessie.ts).
import { eersteBeheerder } from "@/lib/domain/gebruikers";

export function authGeconfigureerd() {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
}

/**
 * Testfase: zonder inloggen met de demo-rolwisselaar (gebruiker/beheerder).
 * - AUTH_DEMO_MODUS=1: altijd open, ook als Clerk al is ingericht;
 * - AUTH_DEMO_MODUS=0: altijd dicht (alleen inloggen; zonder Clerk-sleutels is de app afgesloten);
 * - niet gezet: open zolang Clerk niet is ingericht, daarna alleen inloggen.
 */
export function demoModus() {
  if (process.env.AUTH_DEMO_MODUS === "1") return true;
  if (process.env.AUTH_DEMO_MODUS === "0") return false;
  return !authGeconfigureerd();
}

export function toegestaneDomeinen(): string[] {
  return (process.env.AUTH_TOEGESTANE_DOMEINEN ?? "blauwhoed.nl")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

/** Toegestaan: een adres uit een toegestaan domein, of de eerste beheerder (die mag ook van buiten het domein komen). */
export function emailToegestaan(email: string | null | undefined) {
  const e = email?.toLowerCase();
  if (!e) return false;
  if (e === eersteBeheerder()) return true;
  const domein = e.split("@")[1];
  return Boolean(domein && toegestaneDomeinen().includes(domein));
}

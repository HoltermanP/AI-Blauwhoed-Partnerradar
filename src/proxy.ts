// US-64: alleen ingelogde medewerkers. Next.js 16 'proxy' (voorheen middleware) schermt alle pagina's en API's af, behalve
// de inlog- en registratiepagina, de cron-route (eigen CRON_SECRET), de Blob-uploadroute (eigen controle + webhook) en de
// tenderkoppeling (eigen TENDER_API_KEY). Inloggen loopt via Clerk.
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { authGeconfigureerd, demoModus } from "@/clerk";

const OPENBAAR = [/^\/inloggen(\/|$)/, /^\/registreren(\/|$)/, /^\/api\/verrijking\/run$/, /^\/api\/blob\/upload$/, /^\/api\/tender\/selectie$/];

function isOpenbaar(pad: string) {
  return OPENBAAR.some((r) => r.test(pad));
}

/** Geef het pad door aan de layout (die op de inlogpagina's geen gebruiker ophaalt). */
function door(req: NextRequest) {
  const h = new Headers(req.headers);
  h.set("x-pr-pad", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers: h } });
}

function naarInloggen(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ fout: "Niet ingelogd." }, { status: 401 });
  const url = new URL("/inloggen", req.url);
  if (req.nextUrl.pathname !== "/") url.searchParams.set("terug", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

const metClerk = clerkMiddleware(async (auth, req) => {
  if (isOpenbaar(req.nextUrl.pathname)) return door(req);
  const { userId } = await auth();
  return userId ? door(req) : naarInloggen(req);
});

export default async function proxy(req: NextRequest, ev: NextFetchEvent) {
  // Testfase/demomodus: zonder inloggen open (zie demoModus in src/clerk.ts).
  if (demoModus()) return door(req);
  if (!authGeconfigureerd()) return isOpenbaar(req.nextUrl.pathname) ? door(req) : naarInloggen(req);
  return metClerk(req, ev);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/).*)",
    "/(api|trpc)(.*)"
  ]
};

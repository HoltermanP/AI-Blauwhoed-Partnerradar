// De overzichtspagina Historie is vervallen; oude links gaan naar de hoofdpagina. De historie per marktpartij en per
// project staat in hun dossier (tab Historie). De vorige versie, met de CSV-import van historie, staat in git.
import { redirect } from "next/navigation";

export default function HistoriePagina() {
  redirect("/");
}

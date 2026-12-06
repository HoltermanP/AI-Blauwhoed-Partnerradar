// Het dashboard is vervallen; oude links en bladwijzers gaan naar de hoofdpagina. De vorige versie staat in git.
import { redirect } from "next/navigation";

export default function Dashboard() {
  redirect("/");
}

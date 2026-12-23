// De projectenlijst staat op de hoofdpagina (met de matching ernaast); oude links naar /projecten blijven werken.
import { redirect } from "next/navigation";

export default function ProjectenPagina() {
  redirect("/?weergave=projectmatching");
}

// B5: de chat staat op de hoofdpagina; oude links blijven werken.
import { redirect } from "next/navigation";

export default function ChatPagina() {
  redirect("/");
}

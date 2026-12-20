"use client";
import { useClerk } from "@clerk/nextjs";

export default function UitlogKnop({ label = "Uitloggen", klein = false }: { label?: string; klein?: boolean }) {
  const { signOut } = useClerk();
  return (
    <button type="button" className={klein ? "knop knop-tekst klein" : "knop"} onClick={() => signOut({ redirectUrl: "/inloggen" })}>
      {label}
    </button>
  );
}

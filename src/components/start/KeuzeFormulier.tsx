"use client";
// Filterformulier dat direct toepast zodra een keuzelijst verandert (geen aparte knop nodig).
import Form from "next/form";
import type { ReactNode } from "react";

export default function KeuzeFormulier({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Form
      action="/"
      scroll={false}
      className={className}
      onChange={(e) => {
        if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit();
      }}
    >
      {children}
    </Form>
  );
}

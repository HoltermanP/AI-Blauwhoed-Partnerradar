// Importeren: alle bestandsimports op één plek (marktpartijen, projecten en projecthistorie), in plaats van verspreid over
// de overzichtspagina's.
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import { Kaart, Melding, PaginaKop } from "@/components/ui";
import PartnerImport from "@/components/partners/PartnerImport";
import ProjectImport from "@/components/projecten/ProjectImport";
import CsvImport from "@/components/historie/CsvImport";

export default async function ImporterenPagina() {
  const gebruiker = await huidigeGebruiker();
  const magBewerken = heeftRecht(gebruiker.rol, "bewerken");
  return (
    <>
      <PaginaKop eyebrow="Ophalen" titel="Importeren" intro="Laad marktpartijen, projecten en projecthistorie in vanuit een Excel- of CSV-bestand." />
      {!magBewerken ? <Melding soort="waarschuwing">Alleen-lezen: voor importeren is het recht &lsquo;bewerken&rsquo; nodig.</Melding> : null}
      <Kaart titel="Marktpartijen">
        <PartnerImport magBewerken={magBewerken} />
      </Kaart>
      <Kaart titel="Projecten (Business Central / ERP)">{magBewerken ? <ProjectImport /> : <p className="muted">Geen recht om te importeren.</p>}</Kaart>
      <Kaart titel="Projecthistorie (projectdeelnames)">
        <CsvImport magBewerken={magBewerken} />
      </Kaart>
    </>
  );
}

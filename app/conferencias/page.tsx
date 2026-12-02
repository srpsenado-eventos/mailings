import { carregarRetrato } from "@/app/carregar-retrato";
import { TelaConferencias } from "@/components/conferencias";

// Lê a cada abertura: as conferências mudam fora do ciclo de build.
export const dynamic = "force-dynamic";

export default async function Conferencias() {
  const carga = await carregarRetrato("/conferencias");
  if ("aviso" in carga) return carga.aviso;
  return <TelaConferencias historico={carga.conferencias} aviso={carga.avisoConferencias} />;
}

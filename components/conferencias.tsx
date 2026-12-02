import Link from "next/link";
import type { ConferenciaFinal, HistoricoConferencias } from "@/lib/conferencia-final/tipos";
import { COR_DO_RESULTADO, conferenciasPorGrupo, slugDoGrupo, textoDataHoraConferencia } from "@/lib/painel-conferencias";

function Detalhe({ c }: { c: ConferenciaFinal }) {
  const n = c.contagens;
  return (
    <div className="space-y-3 px-4 py-3 text-sm">
      <p className="text-cinza">
        Conferida em {textoDataHoraConferencia(c.em)}
        {c.conferidoPor ? ` por ${c.conferidoPor}` : ""} · planilha {c.planilha.nome} ({c.planilha.contatosLidos} de {c.planilha.contatosDoGrupo} contatos do grupo)
      </p>
      {c.fontes.length > 0 && (
        <p className="text-xs text-cinza">
          Fontes:{" "}
          {c.fontes.map((f, i) => (
            <span key={f.url}>
              {i > 0 && " · "}
              <a href={f.url} target="_blank" rel="noreferrer" className="underline">{f.url}</a> (lida em {textoDataHoraConferencia(f.lidaEm)})
            </span>
          ))}
        </p>
      )}
      {c.observacao && <p className="text-cinza">Observação: {c.observacao}</p>}
      <p className="text-xs text-cinza">
        {n.confirmados} de {n.conferidos} confirmados · {n.grafiaDiferente} com grafia diferente · {n.foraDoCargo} fora do cargo · {n.naoAchados} não achados · {n.naoVerificados} não verificados · {n.excluidos} excluídos · {n.cepInexistente} com CEP inexistente
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-cinza-claro">
            <tr><th className="py-1 pr-3 font-normal">Nome</th><th className="py-1 pr-3 font-normal">Cargo</th><th className="py-1 pr-3 font-normal">Resultado</th><th className="py-1 pr-3 font-normal">CEP nos Correios</th></tr>
          </thead>
          <tbody>
            {c.pessoas.map((p, i) => (
              <tr key={`${p.nome}-${i}`} className="border-t border-separador align-top">
                <td className="py-1.5 pr-3">{p.nome}{p.nomeNaFonte && p.nomeNaFonte !== p.nome ? <span className="block text-cinza">na fonte: {p.nomeNaFonte}</span> : null}</td>
                <td className="py-1.5 pr-3">{p.cargo}</td>
                <td className="py-1.5 pr-3">
                  <span title={p.motivo} className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium ${COR_DO_RESULTADO[p.resultado]}`}>{p.resultado}</span>
                  {p.motivo && <span className="block text-cinza">{p.motivo}</span>}
                </td>
                <td className="py-1.5 pr-3">{p.cep ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {c.naFonteSemContato.length > 0 && (
        <div>
          <h3 className="text-xs font-medium text-cinza">Na fonte sem contato no grupo</h3>
          <ul className="mt-1 list-inside list-disc text-xs">
            {c.naFonteSemContato.map((p, i) => <li key={`${p.nome}-${i}`}>{p.nome}{p.cargo ? ` · ${p.cargo}` : ""}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

export function TelaConferencias({ historico, aviso }: { historico: HistoricoConferencias; aviso?: string }) {
  const grupos = conferenciasPorGrupo(historico);
  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <header>
        <Link href="/" className="text-sm text-acao underline">← Painel</Link>
        <h1 className="mt-2 font-serif text-3xl font-semibold">Conferências finais</h1>
        <p className="mt-1 text-sm text-cinza">Conferência de cada grupo com a fonte oficial antes da gráfica; a mais recente aberta e as anteriores recolhidas.</p>
      </header>
      {aviso && <p className="mt-3 text-xs text-atencao">{aviso}</p>}
      {grupos.length === 0 && <p className="mt-6 text-sm text-cinza">Nenhuma conferência final registrada ainda.</p>}
      <div className="mt-5 space-y-5">
        {grupos.map((g) => (
          <section key={g.grupo} id={slugDoGrupo(g.grupo)} className="overflow-clip rounded-xl border border-borda bg-cartao">
            <h2 className="border-b border-separador px-4 py-3 font-serif text-lg font-semibold">{g.grupo}</h2>
            <Detalhe c={g.maisRecente} />
            {g.anteriores.map((c) => (
              <details key={c.id} className="border-t border-separador">
                <summary className="cursor-pointer px-4 py-2 text-sm text-cinza">Conferência anterior de {textoDataHoraConferencia(c.em)} · {c.contagens.confirmados} de {c.contagens.conferidos} confirmados</summary>
                <Detalhe c={c} />
              </details>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}

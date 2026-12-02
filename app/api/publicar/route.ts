import { NextRequest, NextResponse } from "next/server";
import { armazemPadrao } from "@/lib/armazem";
import { clienteBlobPadrao } from "@/lib/armazem-blob";
import { armazemConferenciasPadrao } from "@/lib/armazem-conferencias";
import { armazemDecisoesPadrao } from "@/lib/armazem-decisoes";
import { modoDoApp } from "@/lib/modo";
import { origemPermitida } from "@/lib/origem";
import { publicarNaWeb } from "@/lib/publicacao";

/**
 * Publica o último retrato desta máquina no Blob, sem telefone, e-mail e rede social
 * (spec 2026-10-02 §6.3). Só em modo local; na Vercel não existe. O retrato local não muda.
 * As decisões do GT e as conferências finais vão junto (spec 2026-10-30 §4.1.2, 2026-12-01 §5);
 * sem arquivo, vão vazias. A lógica (ler tudo antes de gravar, 422 sem tocar o Blob) está em
 * `publicarNaWeb` (`lib/publicacao.ts`), testada.
 */
export async function POST(req: NextRequest) {
  if (!origemPermitida(req.headers)) return NextResponse.json({ ok: false, message: "Origem não permitida." }, { status: 403 });
  if (modoDoApp() === "web") return NextResponse.json({ ok: false, message: "Não disponível." }, { status: 404 });
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return NextResponse.json({ ok: false, message: "Publicação não configurada: falta BLOB_READ_WRITE_TOKEN em .env.local." }, { status: 400 });
  try {
    const r = await publicarNaWeb({
      retrato: armazemPadrao(),
      decisoes: armazemDecisoesPadrao(),
      conferencias: armazemConferenciasPadrao(),
      cliente: clienteBlobPadrao(token),
      agora: () => new Date(),
    });
    return NextResponse.json(r.corpo, { status: r.status });
  } catch (err) {
    // Só o motivo técnico: nunca o retrato.
    console.error("[/api/publicar] falha:", err instanceof Error ? err.message : "erro desconhecido");
    return NextResponse.json({ ok: false, message: "Não foi possível publicar. Tente de novo." }, { status: 500 });
  }
}

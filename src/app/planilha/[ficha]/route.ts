import { envioPorFicha } from "@/lib/dados";
import { gerarPlanilha } from "@/lib/planilha";

export async function GET(_req: Request, { params }: { params: Promise<{ ficha: string }> }) {
  try {
    const e = await envioPorFicha((await params).ficha);
    if (!e) return new Response("Planilha não encontrada.", { status: 404 });
    return new Response(new Uint8Array(await gerarPlanilha(e.conteudo, e.versao)), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="refeicoes-${e.conteudo.mes}.xlsx"`,
        "cache-control": "private, no-store", "x-robots-tag": "noindex",
      },
    });
  } catch (e) {
    console.error("planilha falhou", (e as Error).message);
    return new Response("Não foi possível abrir a planilha agora. Tente de novo.", { status: 500 });
  }
}

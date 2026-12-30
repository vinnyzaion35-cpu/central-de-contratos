import { readFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import { ITENS, NOMES, type Resumo } from "./conta";
import { diaDaSemana, diaMes, nomeMes } from "./datas";

const cor = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
export async function gerarPlanilha(r: Resumo, versao: number) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`${nomeMes(r.mes)} ${r.mes.slice(0, 4)}`, {
    views: [{ showGridLines: false, state: "frozen", ySplit: 9 }],
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true },
  });
  ws.columns = [{ width: 10 }, { width: 13 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 16 }];
  const logo = await readFile(path.join(process.cwd(), "public/img/logo.jpg"));
  ws.addImage(wb.addImage({ base64: logo.toString("base64"), extension: "jpeg" }), { tl: { col: 0, row: 0 }, ext: { width: 185, height: 130 } });
  ws.getCell("D2").value = "Planilha de refeições";
  ws.getCell("D2").font = { bold: true, size: 16 };
  ws.getCell("D3").value = `${nomeMes(r.mes)} de ${r.mes.slice(0, 4)}`;
  ws.getCell("D3").font = { size: 13 };
  if (versao > 1) ws.getCell("D4").value = `Corrigida, versão ${versao}`;
  const topo = ws.getRow(9);
  topo.values = ["Dia", "", ...ITENS.map((i) => NOMES[i]), "Valor"];
  topo.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = cor("FF9C1610"); });
  for (const l of r.linhas) {
    const row = ws.addRow([diaMes(l.data), diaDaSemana(l.data), l.merenda, l.almoco, l.janta, l.valor / 100]);
    row.eachCell((c) => { c.border = { bottom: { style: "thin", color: { argb: "FFE3D8C2" } } }; });
  }
  const fim = 9 + r.linhas.length;
  const soma = (col: string, result: number) => (r.linhas.length ? { formula: `SUM(${col}10:${col}${fim})`, result } : 0);
  const total = ws.addRow(["Total", "", soma("C", r.quantidades.merenda), soma("D", r.quantidades.almoco), soma("E", r.quantidades.janta), soma("F", r.total / 100)]);
  total.eachCell({ includeEmpty: true }, (c) => { c.font = { bold: true, size: 12 }; c.fill = cor("FFECDCC0"); });
  const val = ws.addRow(["Em reais", "", ...ITENS.map((i) => r.valores[i] / 100)]);
  for (const c of [3, 4, 5]) val.getCell(c).numFmt = '"R$" #,##0.00';
  ws.getColumn(6).numFmt = '"R$" #,##0.00';
  for (let n = 9; n <= fim + 2; n++) for (let c = 3; c <= 6; c++) ws.getRow(n).getCell(c).alignment = { horizontal: "right" };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

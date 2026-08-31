import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const applicationDirectory = path.resolve(scriptDirectory, "..");
const sourcePath = path.resolve(process.argv[2] || path.join(applicationDirectory, "..", "..", "DADOS(LOCAIS) (2).csv"));
const indexPath = path.join(applicationDirectory, "index.html");
const dataPath = path.join(applicationDirectory, "dados", "cronograma.txt");
const projectStart = "2026-09-14";
const datasetVersion = "dados-locais-2-datas-separadas-2026-08-28";
const modelVersion = 5;

function parseDelimited(text, delimiter = ";") {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === delimiter && !quoted) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  row.push(field);
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function serializeDelimited(headers, rows, delimiter = ";") {
  const escapeField = (value) => {
    const text = String(value ?? "");
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [headers, ...rows.map((row) => headers.map((header) => row[header] || ""))]
    .map((row) => row.map(escapeField).join(delimiter))
    .join("\r\n");
}

function decodeCsv(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(buffer).replace(/^\uFEFF/, "");
  }
}

function isoDate(day, month) {
  return `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parsePeriod(value) {
  const match = String(value || "").match(/(\d{1,2})\/(\d{1,2})\s*[aA]\s*(\d{1,2})\/(\d{1,2})/);
  if (!match) return { start: "", end: "" };
  return { start: isoDate(match[1], match[2]), end: isoDate(match[3], match[4]) };
}

function parseFullDate(value) {
  const match = String(value || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  return `${match[3]}-${String(match[2]).padStart(2, "0")}-${String(match[1]).padStart(2, "0")}`;
}

function formatBrazilianDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function canonicalTeam(value) {
  const team = String(value || "").trim();
  return team.toLocaleUpperCase("pt-BR") === "TERCEIRIZADA" ? "Terceirizada" : team;
}

const csvBuffer = fs.readFileSync(sourcePath);
const csvText = decodeCsv(csvBuffer);
const parsedRows = parseDelimited(csvText);
const headers = parsedRows.shift().map((header) => header.trim());
const csvRows = parsedRows
  .map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index]?.trim() || ""])))
  .filter((row) => Number.isInteger(Number(row.ORD)) && Number(row.ORD) > 0);

if (csvRows.length !== 238) {
  throw new Error(`Esperadas 238 unidades no CSV; encontradas ${csvRows.length}.`);
}

const outputHeaders = headers.filter((header) => !["DATA DE INÍCIO", "DATA DE FIM"].includes(header));
const dataColumnIndex = outputHeaders.indexOf("DATA");
if (dataColumnIndex < 0) throw new Error('A coluna "DATA" não foi encontrada no CSV.');
outputHeaders.splice(dataColumnIndex + 1, 0, "DATA DE INÍCIO", "DATA DE FIM");

csvRows.forEach((row) => {
  const period = parsePeriod(row.DATA);
  row["DATA DE INÍCIO"] = formatBrazilianDate(period.start);
  row["DATA DE FIM"] = formatBrazilianDate(period.end);
});

fs.writeFileSync(sourcePath, `\uFEFF${serializeDelimited(outputHeaders, csvRows)}\r\n`, "utf8");

let indexContents = fs.readFileSync(indexPath, "utf8");
const rawMatch = indexContents.match(/const INITIAL_RAW = (\[[\s\S]*?\]);\r?\n\s*const STORAGE_KEY/);
if (!rawMatch) throw new Error("Não foi possível localizar INITIAL_RAW em index.html.");

const currentRaw = JSON.parse(rawMatch[1]);
const sourceByOrder = new Map(csvRows.map((row) => [Number(row.ORD), row]));
const missingOrders = currentRaw.filter((unit) => !sourceByOrder.has(Number(unit.ord))).map((unit) => unit.ord);
if (missingOrders.length) throw new Error(`ORDs ausentes no CSV: ${missingOrders.join(", ")}.`);

const updatedRaw = currentRaw.map((unit) => {
  const row = sourceByOrder.get(Number(unit.ord));
  const period = parsePeriod(row.DATA);
  const startDate = parseFullDate(row["DATA DE INÍCIO"]) || period.start;
  const endDate = parseFullDate(row["DATA DE FIM"]) || period.end;
  const week = Number(String(row.PERIODO).match(/\d+/)?.[0] || 0);
  const stage = Number(String(row.ETAPA).match(/\d+/)?.[0] || 0);
  return {
    ...unit,
    comarca: row.COMARCA || unit.comarca,
    nome: row["NOME DO IMÓVEL"] || unit.nome,
    tipo: row.TIPO || unit.tipo,
    cam1: Number(row["CAM TIPO 1 C/ LICENÇAS"] || 0),
    cam2: Number(row["CAM TIPO 2 C/ LICENÇAS"] || 0),
    cam3: Number(row["CAM TIPO 3 C/ LICENÇAS"] || 0),
    etapa: stage,
    equipePlanilha: canonicalTeam(row.REGIAO),
    semanaPlanilha: week,
    inicioPlanilha: startDate,
    fimPlanilha: endDate,
  };
});

const compactRaw = JSON.stringify(updatedRaw);
indexContents = indexContents.replace(rawMatch[1], compactRaw);
indexContents = indexContents.replace(/const MODEL_VERSION = \d+;/, `const MODEL_VERSION = ${modelVersion};`);
indexContents = indexContents.replace(/const DATASET_VERSION = "[^"]+";/, `const DATASET_VERSION = "${datasetVersion}";`);
indexContents = indexContents.replace(/const PROJECT_START = "[^"]+";/, `const PROJECT_START = "${projectStart}";`);
fs.writeFileSync(indexPath, indexContents, "utf8");

const teams = ["Equipe 1", "Equipe 2", "Equipe 3", "Equipe 4", "Terceirizada"];
const model = {
  version: modelVersion,
  datasetVersion,
  startDate: projectStart,
  teams,
  taskOrders: {},
  units: updatedRaw.map((raw) => ({
    ...raw,
    etapa: Number(raw.etapa || 0),
    infra: {
      week: Number(raw.semanaPlanilha || 0),
      start: raw.inicioPlanilha || "",
      end: raw.fimPlanilha || "",
      teams: raw.equipePlanilha ? [String(raw.equipePlanilha)] : [],
    },
    equipment: { week: 0, start: "", end: "", teams: [] },
    activation: { week: 0, start: "", end: "", teams: [] },
    notes: "",
    manualSchedule: Boolean(raw.equipePlanilha || raw.semanaPlanilha || raw.inicioPlanilha || raw.fimPlanilha),
    sourceMissing: false,
  })),
  updatedAt: new Date().toISOString(),
};

fs.writeFileSync(dataPath, `${JSON.stringify(model, null, 2)}\n`, "utf8");

const scheduled = model.units.filter((unit) => unit.infra.start && unit.infra.end);
console.log(`Atualizadas ${model.units.length} unidades; ${scheduled.length} períodos completos gravados.`);

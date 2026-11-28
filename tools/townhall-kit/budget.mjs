#!/usr/bin/env node
// Extracts each town's spending from the official open data into a small JSON file.
//
//   node tools/townhall-kit/budget.mjs
//
// Inputs (public, kept out of git in sources/raw/bdap/):
//   bdap_rendiconto_<year>_veneto.zip  OpenBDAP (MEF - RGS), "Rendiconto - Schemi di
//                                      bilancio", Veneto: closing accounts of every body
//   istat_posas_<year>.zip             ISTAT, resident population on 1 January by town
// Output (in git): sources/budget/<slug>.json for every town whose config has
// "budget": {"istat_code": "<province><town>"}.
//
// The site loads that file on the first budget question, so it stays small: one row per
// year, mission, programme and title, with commitments and payments in euro.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const KIT = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(KIT, "../..");
const RAW = join(ROOT, "sources/raw/bdap");
const OUT = join(ROOT, "sources/budget");

export const BDAP_URL = "https://openbdap.rgs.mef.gov.it/it/FET/Analizza";
export const BDAP_FILE_URL = (year) =>
  `https://openbdap.rgs.mef.gov.it/Datasets_FET/Rendiconto/${year}/${year}_Rendiconto%20-%20Schemi%20di%20bilancio_VENETO.zip`;
export const ISTAT_URL = "https://demo.istat.it/";

/** Read one member of a zip file as text, with unzip or the Windows tar. */
function readZipMember(zip, member) {
  const options = { maxBuffer: 512 * 1024 * 1024, encoding: "utf8" };
  try {
    return execFileSync("unzip", ["-p", zip, member], options);
  } catch {
    return execFileSync("tar", ["-xOf", zip, member], options);
  }
}

/** Split one line of the semicolon-separated, double-quoted CSV files. */
export function splitCsvLine(line) {
  const out = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";") { out.push(field); field = ""; }
    else field += ch;
  }
  out.push(field);
  return out;
}

const cents = (text) => Math.round(Number(text || 0) * 100) / 100;

/**
 * Spending rows of the given towns for one year.
 *
 * :param csv: Text of "<year>_Rendiconto SDB Spese_VENETO.csv".
 * :param codes: Set of ISTAT codes (province + town, 6 digits).
 * :return: Map code -> {name, rows: [[mission, programme, title, commitments, payments]], labels}
 */
export function parseSpending(csv, codes) {
  const lines = csv.split(/\r?\n/).filter(Boolean);
  const head = splitCsvLine(lines[0].replace(/^﻿/, ""));
  const col = (name) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`Column "${name}" not found`);
    return i;
  };
  const c = {
    kind: col("Codice Tipologia Soggetto"),
    name: col("Denominazione Soggetto"),
    province: col("Codice Provincia"),
    town: col("Codice Comune"),
    mission: col("Codice Missione Arconet"),
    missionName: col("Desc Missione Arconet"),
    programme: col("Codice Programma Arconet"),
    programmeName: col("Desc Programma Arconet"),
    title: col("Codice Titolo Spese Arconet"),
    titleName: col("Desc Titolo Spese Arconet"),
    commitments: col("Impegni"),
    payments: col("Tot. Pag."),
  };
  const result = new Map();
  for (const line of lines.slice(1)) {
    const f = splitCsvLine(line);
    // Only the town itself, not its institutions or companies.
    if (f[c.kind] !== "ELCOMU") continue;
    const code = `${f[c.province]}${f[c.town]}`;
    if (!codes.has(code)) continue;
    const entry = result.get(code) || { name: f[c.name], rows: [], missions: {}, programmes: {}, titles: {} };
    const mission = f[c.mission];
    const programme = `${mission}.${f[c.programme]}`;
    const title = String(Number(f[c.title]));
    entry.missions[mission] = f[c.missionName].replace(/\s+/g, " ").trim();
    entry.programmes[programme] = f[c.programmeName].replace(/\s+/g, " ").trim();
    entry.titles[title] = f[c.titleName].replace(/\s+/g, " ").trim();
    const commitments = cents(f[c.commitments]);
    const payments = cents(f[c.payments]);
    if (commitments || payments) entry.rows.push([mission, programme, Number(title), commitments, payments]);
    result.set(code, entry);
  }
  return result;
}

/**
 * Resident population on 1 January from an ISTAT POSAS file (row "Età" 999 = total).
 */
export function parsePopulation(csv, codes) {
  const result = new Map();
  for (const line of csv.split(/\r?\n/)) {
    const f = splitCsvLine(line);
    if (codes.has(f[0]) && f[2] === "999") result.set(f[0], Number(f[f.length - 1]));
  }
  return result;
}

function run() {
  const configs = readdirSync(join(KIT, "comuni"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(KIT, "comuni", f), "utf8")))
    .filter((c) => c.budget?.istat_code);
  if (!configs.length) throw new Error("No town config has budget.istat_code");
  const codes = new Set(configs.map((c) => c.budget.istat_code));

  const years = readdirSync(RAW)
    .map((f) => /^bdap_rendiconto_(\d{4})_veneto\.zip$/.exec(f)?.[1])
    .filter(Boolean)
    .map(Number)
    .sort();
  if (!years.length) throw new Error(`No OpenBDAP files in ${RAW}`);

  const towns = new Map(configs.map((c) => [c.budget.istat_code, {
    config: c, name: "", rows: [], missions: {}, programmes: {}, titles: {}, population: {},
  }]));

  for (const year of years) {
    const csv = readZipMember(join(RAW, `bdap_rendiconto_${year}_veneto.zip`), `${year}_Rendiconto SDB Spese_VENETO.csv`);
    for (const [code, entry] of parseSpending(csv, codes)) {
      const town = towns.get(code);
      town.name = entry.name;
      Object.assign(town.missions, entry.missions);
      Object.assign(town.programmes, entry.programmes);
      Object.assign(town.titles, entry.titles);
      town.rows.push(...entry.rows.map((r) => [year, ...r]));
    }
    const posas = join(RAW, `istat_posas_${year}.zip`);
    if (existsSync(posas)) {
      const population = parsePopulation(readZipMember(posas, `POSAS_${year}_it_Comuni.csv`), codes);
      for (const [code, people] of population) towns.get(code).population[year] = people;
    }
  }

  mkdirSync(OUT, { recursive: true });
  for (const town of towns.values()) {
    const c = town.config;
    const covered = [...new Set(town.rows.map((r) => r[0]))].sort();
    if (!covered.length) throw new Error(`${c.name}: no rows found for ISTAT code ${c.budget.istat_code}`);
    const data = {
      municipality: c.name,
      bdap_name: town.name,
      istat_code: c.budget.istat_code,
      years: covered,
      source: {
        name: "OpenBDAP (MEF - Ragioneria Generale dello Stato), Rendiconto - Schemi di bilancio, Spese",
        url: BDAP_URL,
        files: Object.fromEntries(covered.map((y) => [y, BDAP_FILE_URL(y)])),
        measures: {
          commitments: "Impegni (commitments of the year, competence basis), euro",
          payments: "Totale pagamenti (payments in the year, on current and past commitments), euro",
        },
      },
      population: {
        source: "ISTAT, popolazione residente al 1° gennaio (POSAS)",
        url: ISTAT_URL,
        note: "Resident population on 1 January of the same year.",
        values: town.population,
      },
      missions: sortKeys(town.missions),
      programmes: sortKeys(town.programmes),
      titles: sortKeys(town.titles),
      columns: ["year", "mission", "programme", "title", "commitments", "payments"],
      rows: town.rows,
    };
    const file = join(OUT, `${c.slug}.json`);
    writeFileSync(file, `${JSON.stringify(data)}\n`);
    console.log(`${c.name}: ${town.rows.length} rows, years ${covered[0]}-${covered.at(-1)}, population for ${Object.keys(town.population).join(", ") || "no year"} -> ${file}`);
  }
}

function sortKeys(object) {
  return Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run();

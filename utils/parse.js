import * as cheerio from "cheerio";

export function parseHtmlToStructured(html) {
  const $ = cheerio.load(html || "");

  const tx = (s) => (s || "").replace(/\s+/g, " ").trim();

  const tables = $("table");
  for (let i = 0; i < tables.length; i++) {
    const t = tables.eq(i);
    const txt = tx(t.text());
    if (txt.length < 10) continue;

    let headers = [];
    const firstRowCells = t.find("tr").first().find("th,td");
    firstRowCells.each((_, c) => headers.push(tx($(c).text())));

    const looksHeader = headers.some((h) => /name|app|allot|appli|shares|pan|status|client|dp|boid/i.test(h));

    const rows = [];
    t.find("tr").each((ri, row) => {
      if (ri === 0 && looksHeader) return;
      const cols = [];
      $(row).find("th,td").each((_, cell) => cols.push(tx($(cell).text())));
      if (cols.join("").length > 0) rows.push(cols);
    });

    let objects = [];
    if (looksHeader && headers.length > 0) {
      objects = rows.map((arr) => {
        const obj = {};
        for (let j = 0; j < Math.max(headers.length, arr.length); j++) {
          const key = headers[j] || `col_${j + 1}`;
          obj[key] = arr[j] || "";
        }
        return obj;
      });
    }

    return {
      ok: true,
      headers: looksHeader ? headers : [],
      rows,
      objects,
      summary: rows.map((r) => r.join(" | ")).join("\n")
    };
  }

  const statusLike = $("*[id*='status' i], *[class*='status' i]").first();
  if (statusLike.length) {
    const s = tx(statusLike.text());
    if (s) return { ok: true, headers: [], rows: [], objects: [], summary: s.slice(0, 1200) };
  }

  const visible = tx($("body").text());
  return { ok: !!visible, headers: [], rows: [], objects: [], summary: visible.slice(0, 1200) };
}

export function summarizeParsed(parsed){
  if (!parsed) return { text: "", fields: {} };
  const pick = (obj, regex) => {
    for (const k of Object.keys(obj || {})){
      if (regex.test(k)) return obj[k];
    }
    return "";
  };
  let best = {};
  if (Array.isArray(parsed.objects) && parsed.objects.length){
    const o = parsed.objects[0];
    best = {
      applicant: pick(o, /name|applicant|holder/i),
      application: pick(o, /application|app no|appl\.? no|form/i),
      shares_applied: pick(o, /applied/i),
      shares_allotted: pick(o, /allot|allotted/i),
      status: pick(o, /status|result/i)
    };
  }
  const lines = [];
  if (best.status) lines.push(`Status: ${best.status}`);
  if (best.shares_applied) lines.push(`Applied: ${best.shares_applied}`);
  if (best.shares_allotted) lines.push(`Allotted: ${best.shares_allotted}`);
  if (best.applicant) lines.push(`Applicant: ${best.applicant}`);
  if (best.application) lines.push(`Application: ${best.application}`);
  const fallback = (!lines.length && parsed.summary) ? parsed.summary : "";
  return { text: lines.join(" | ") || fallback || "", fields: best };
}
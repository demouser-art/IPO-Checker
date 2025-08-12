import * as cheerio from "cheerio";

export function parseHtmlToStructured(html) {
  const $ = cheerio.load(html || "");

  // Helper: normalize text
  const tx = (s) => (s || "").replace(/\s+/g, " ").trim();

  // Find the first non-empty table with meaningful content
  const tables = $("table");
  for (let i = 0; i < tables.length; i++) {
    const t = tables.eq(i);
    const txt = tx(t.text());
    if (txt.length < 10) continue;

    // Extract headers if present
    let headers = [];
    const firstRowCells = t.find("tr").first().find("th,td");
    firstRowCells.each((_, c) => headers.push(tx($(c).text())));

    // If headers are too generic, we might need to skip first row as data
    const isHeaderRow = headers.some((h) => /name|app|allot|appli|shares|pan|status/i.test(h));

    const rows = [];
    t.find("tr").each((ri, row) => {
      if (ri === 0 && isHeaderRow) return; // skip header row
      const cols = [];
      $(row)
        .find("th,td")
        .each((_, cell) => cols.push(tx($(cell).text())));
      if (cols.join("").length > 0) rows.push(cols);
    });

    // Build objects if headers seem valid and have matching length
    let objects = [];
    if (isHeaderRow && headers.length > 0) {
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
      headers: isHeaderRow ? headers : [],
      rows,
      objects,
      summary: rows.map((r) => r.join(" | ")).join("\n")
    };
  }

  // If no table, try to find status-like element
  const statusLike = $("*[id*='status' i], *[class*='status' i]").first();
  if (statusLike.length) {
    const s = tx(statusLike.text());
    if (s) return { ok: true, headers: [], rows: [], objects: [], summary: s.slice(0, 1200) };
  }

  // Fallback: full body text
  const visible = tx($("body").text());
  return { ok: !!visible, headers: [], rows: [], objects: [], summary: visible.slice(0, 1200) };
}
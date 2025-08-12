import axios from "axios";
import * as cheerio from "cheerio";
import { buildKfinInjectScript, parseKfinResult } from "./kfin";

const UA = "Mozilla/5.0 (Linux; Android 12; RN-Expo) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0 Mobile Safari/537.36";
const DEFAULT_HEADERS = {
  "User-Agent": UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
};

async function genericFetchOptions(url) {
  const res = await axios.get(url, { headers: DEFAULT_HEADERS });
  const $ = cheerio.load(res.data);
  let bestSelect = null;
  $("select").each((_, el) => {
    const options = $(el).find("option");
    const items = [];
    options.each((__, op) => {
      const text = $(op).text().trim();
      const value = $(op).attr("value") || text;
      if (text && text.length > 2 && !/select/i.test(text)) {
        items.push({ text, value });
      }
    });
    if (items.length >= 2 && !bestSelect) {
      bestSelect = { name: $(el).attr("name") || $(el).attr("id") || "", items };
    }
  });
  return bestSelect?.items || [];
}

function buildGenericInjectScript({ pan, ipoText }) {
  const safePan = String(pan || "").replace(/'/g, "\\'");
  const safeIpo = String(ipoText || "").replace(/'/g, "\\'");
  return `
    (function(){
      function setVal(el, val){ if(!el) return; el.value = val; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }
      function clickEl(el){ if(!el) return; el.click(); el.dispatchEvent(new Event('click', {bubbles:true})); }
      function findByLabel(regex){
        var labs = Array.from(document.querySelectorAll('label'));
        for (var lb of labs){ if (regex.test((lb.innerText||'') + ' ' + (lb.textContent||''))){
          var forId = lb.getAttribute('for'); if(forId){ var el = document.getElementById(forId); if(el) return el; }
          var input = lb.querySelector('input,select,textarea'); if(input) return input;
        } }
        return null;
      }
      function pickIpo(){
        // try select with matching option
        var selects = Array.from(document.querySelectorAll('select'));
        for (var s of selects){
          var options = Array.from(s.options || []);
          var match = options.find(o => (o.textContent||'').trim().toLowerCase() === '${safeIpo}'.toLowerCase());
          if (!match) match = options.find(o => (o.textContent||'').trim().toLowerCase().includes('${safeIpo}'.toLowerCase()));
          if (match){ s.value = match.value; s.dispatchEvent(new Event('change', {bubbles:true})); return true; }
        }
        // try label near select
        var sl = findByLabel(/company|issue|ipo/i);
        if (sl && sl.tagName === 'SELECT'){
          var opts = Array.from(sl.options||[]);
          var m = opts.find(o => (o.textContent||'').toLowerCase().includes('${safeIpo}'.toLowerCase()));
          if (m){ sl.value = m.value; sl.dispatchEvent(new Event('change', {bubbles:true})); return true; }
        }
        return false;
      }
      function fillPan(){
        var input = document.querySelector('input[name*=PAN i], input[id*=PAN i], input[placeholder*=PAN i], input[type="text"]');
        if (!input){ input = findByLabel(/pan/i); }
        setVal(input, '${safePan}');
        var panRadio = Array.from(document.querySelectorAll('input[type="radio"], input[type="checkbox"]').values()).find(x=>/pan/i.test(x.name||x.id||''));
        if (panRadio) clickEl(panRadio);
        // try Enter to submit if there's no button later
        if (input){ input.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true})); }
        return !!input;
      }
      function trySubmit(){
        var btn = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], a')).find(x=>/submit|search|view|status|go|check|get|find/i.test((x.innerText||x.value||'').toLowerCase()));
        if(btn){ clickEl(btn); return true; }
        return false;
      }
      function extract(){
        var resultRoot = document.querySelector('#result, .result, #pnlStatus, #ctl00_ContentPlaceHolder1_pnlStatus, table, .status, #status');
        var html = resultRoot ? resultRoot.outerHTML : document.body.innerHTML;
        try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'registrarResult', html: html.slice(0, 200000)})); } catch(e){}
      }
      var runs=0; var t=setInterval(function(){
        runs++;
        pickIpo();
        var ok2 = fillPan();
        trySubmit();
        if (runs>12) { clearInterval(t); setTimeout(extract, 1800); }
      }, 700);
    })();
    true;
  `;
}

function parseGenericResult(html){
  try{
    const $ = cheerio.load(html || "");
    let text = "";
    const firstNonEmptyTable = (() => {
      const tables = $("table");
      for (let i=0;i<tables.length;i++){
        const t = tables.eq(i);
        if (t.text().trim().length>10) return t;
      }
      return null;
    })();
    if (firstNonEmptyTable){
      firstNonEmptyTable.find("tr").each((i, row)=>{
        const cols = [];
        $(row).find("th,td").each((j, cell)=>{ cols.push($(cell).text().replace(/\s+/g,' ').trim()); });
        if(cols.join("").length>0){ text += cols.join(" | ") + "\n"; }
      });
      if (text) return { ok: true, summary: text.trim() };
    }
    const statusLike = $("*[id*='status' i], *[class*='status' i]").first();
    if (statusLike.length){
      const s = statusLike.text().replace(/\s+/g,' ').trim();
      if (s) return { ok: true, summary: s.slice(0, 1200) };
    }
    const visible = $("body").text().replace(/\s+/g,' ').trim();
    return { ok: !!visible, summary: visible.slice(0, 1200) };
  }catch(e){
    return { ok: false, error: String(e.message||e) };
  }
}

export const REGISTRAR_CONFIGS = {
  kfintech: {
    id: 'kfintech',
    name: 'KFin Technologies',
    url: 'https://kosmic.kfintech.com/ipostatus',
    fetchOptions: async () => genericFetchOptions('https://kosmic.kfintech.com/ipostatus'),
    buildInjectScript: buildKfinInjectScript,
    parseResult: parseKfinResult
  },
  linkintime: {
    id: 'linkintime',
    name: 'Link Intime India',
    url: 'https://linkintime.co.in/initial_offer/public-issues.html',
    fetchOptions: async () => genericFetchOptions('https://linkintime.co.in/initial_offer/public-issues.html'),
    buildInjectScript: buildGenericInjectScript,
    parseResult: parseGenericResult
  },
  bigshare: {
    id: 'bigshare',
    name: 'Bigshare Services',
    url: 'https://ipo.bigshareonline.com/IPO_Status.html',
    fetchOptions: async () => genericFetchOptions('https://ipo.bigshareonline.com/IPO_Status.html'),
    buildInjectScript: buildGenericInjectScript,
    parseResult: parseGenericResult
  },
  cameo: {
    id: 'cameo',
    name: 'Cameo Corporate Services',
    url: 'https://ipo.cameoindia.com/',
    fetchOptions: async () => genericFetchOptions('https://ipo.cameoindia.com/'),
    buildInjectScript: buildGenericInjectScript,
    parseResult: parseGenericResult
  },
  skylinerta: {
    id: 'skylinerta',
    name: 'Skyline Financial Services',
    url: 'https://www.skylinerta.com/ipo-allotment-status.php',
    fetchOptions: async () => genericFetchOptions('https://www.skylinerta.com/ipo-allotment-status.php'),
    buildInjectScript: buildGenericInjectScript,
    parseResult: parseGenericResult
  }
};

export function getRegistrarConfig(id){
  return REGISTRAR_CONFIGS[id];
}
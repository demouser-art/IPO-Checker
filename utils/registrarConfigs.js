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
      function pickIpo(){
        var selects = Array.from(document.querySelectorAll('select'));
        for (var s of selects){
          var options = Array.from(s.options || []);
          var match = options.find(o => (o.textContent||'').trim().toLowerCase() === '${safeIpo}'.toLowerCase());
          if (!match) match = options.find(o => (o.textContent||'').trim().toLowerCase().includes('${safeIpo}'.toLowerCase()));
          if (match){ s.value = match.value; s.dispatchEvent(new Event('change', {bubbles:true})); return true; }
        }
        return false;
      }
      function fillPan(){
        var input = document.querySelector('input[name*=PAN i], input[id*=PAN i], input[placeholder*=PAN i], input[type="text"]');
        setVal(input, '${safePan}');
        var panRadio = Array.from(document.querySelectorAll('input[type="radio"], input[type="checkbox"]').values()).find(x=>/pan/i.test(x.name||x.id||''));
        if (panRadio) clickEl(panRadio);
        return !!input;
      }
      function trySubmit(){
        var btn = Array.from(document.querySelectorAll('button, input[type="submit"], a')).find(x=>/submit|search|view|status|go|check/i.test(x.innerText||x.value||''));
        if(btn){ clickEl(btn); return true; }
        return false;
      }
      function extract(){
        var resultRoot = document.querySelector('#result, .result, #pnlStatus, #ctl00_ContentPlaceHolder1_pnlStatus, table, .status');
        var html = resultRoot ? resultRoot.outerHTML : document.body.innerHTML;
        try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'registrarResult', html: html.slice(0, 200000)})); } catch(e){}
      }
      var n=0; var t=setInterval(function(){
        n++;
        pickIpo();
        var ok2 = fillPan();
        if (ok2) { trySubmit(); }
        if (n>10) { clearInterval(t); setTimeout(extract, 1500); }
      }, 700);
    })();
    true;
  `;
}

function parseGenericResult(html){
  try{
    const $ = cheerio.load(html || "");
    let text = "";
    const firstTable = $("table").first();
    if (firstTable.length){
      firstTable.find("tr").each((i, row)=>{
        const cols = [];
        $(row).find("th,td").each((j, cell)=>{ cols.push($(cell).text().trim()); });
        if(cols.join("").length>0){ text += cols.join(" | ") + "\n"; }
      });
      if (text) return { ok: true, summary: text.trim() };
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
import axios from "axios";
import * as cheerio from "cheerio";
import { parseHtmlToStructured } from "./parse";

const KFIN_URL = "https://kosmic.kfintech.com/ipostatus";

export async function fetchKfinIpoOptions() {
  const res = await axios.get(KFIN_URL, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Linux; Android 12; RN-Expo) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0 Mobile Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    }
  });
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

export function buildKfinInjectScript({ pan, ipoText }) {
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
        var btn = Array.from(document.querySelectorAll('button, input[type="submit"], a, input[type="button"]')).find(x=>/submit|search|view|status|go|check|get|find/i.test((x.innerText||x.value||'').toLowerCase()));
        if(btn){ clickEl(btn); return true; }
        return false;
      }
      function extract(){
        var resultRoot = document.querySelector('#result, .result, #ctl00_ContentPlaceHolder1_pnlStatus, table, .status, #status');
        var html = resultRoot ? resultRoot.outerHTML : document.body.innerHTML;
        try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'kfinResult', html: html.slice(0, 200000)})); } catch(e){}
      }
      var n=0; var t=setInterval(function(){
        n++;
        pickIpo();
        var ok2 = fillPan();
        if (ok2) { trySubmit(); }
        if (n>12) { clearInterval(t); setTimeout(extract, 1800); }
      }, 700);
    })();
    true;
  `;
}

export function parseKfinResult(html){
  return parseHtmlToStructured(html);
}
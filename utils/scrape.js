import axios from "axios";
import * as cheerio from "cheerio";
import { Platform } from "react-native";
import { REGISTRARS } from "./registrars";

const DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 12; RN-Expo) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0 Mobile Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/ *;q=0.8"
};

// Minimal per-registrar scraper stubs. Real flows often need POST and captcha; we return a preview.
const scrapers = {
  kfintech: async (pan) => {
    const url = "https://kosmic.kfintech.com/ipostatus";
    const res = await axios.get(url, { headers: DEFAULT_HEADERS });
    const $ = cheerio.load(res.data);
    const title = $("title").text().trim();
    return { registrarId: "kfintech", ok: true, title, preview: String(res.data).slice(0, 800), hint: "KFintech usually needs IPO selection + captcha. Use Open to complete manually." };
  },
  linkintime: async (pan) => {
    const url = "https://linkintime.co.in/initial_offer/public-issues.html";
    const res = await axios.get(url, { headers: DEFAULT_HEADERS });
    const $ = cheerio.load(res.data);
    const title = $("title").text().trim();
    return { registrarId: "linkintime", ok: true, title, preview: String(res.data).slice(0, 800), hint: "Requires IPO selection and human verification. Complete on the site if needed." };
  },
  bigshare: async (pan) => {
    const url = "https://ipo.bigshareonline.com/IPO_Status.html";
    const res = await axios.get(url, { headers: DEFAULT_HEADERS });
    const $ = cheerio.load(res.data);
    const title = $("title").text().trim();
    return { registrarId: "bigshare", ok: true, title, preview: String(res.data).slice(0, 800), hint: "Bigshare shows captcha on status. Manual solve likely required." };
  },
  cameo: async (pan) => {
    const url = "https://ipo.cameoindia.com/";
    const res = await axios.get(url, { headers: DEFAULT_HEADERS });
    const $ = cheerio.load(res.data);
    const title = $("title").text().trim();
    return { registrarId: "cameo", ok: true, title, preview: String(res.data).slice(0, 800), hint: "Cameo typically requires selecting IPO + captcha." };
  },
  skylinerta: async (pan) => {
    const url = "https://www.skylinerta.com/ipo-allotment-status.php";
    const res = await axios.get(url, { headers: DEFAULT_HEADERS });
    const $ = cheerio.load(res.data);
    const title = $("title").text().trim();
    return { registrarId: "skylinerta", ok: true, title, preview: String(res.data).slice(0, 800), hint: "Skyline page provides form; complete on site if needed." };
  }
};

export async function scrapeAllotment(pan, registrarId) {
  if (Platform.OS === "web") {
    // Most registrars block browser requests due to CORS and anti-bot.
    throw new Error("Direct scraping blocked by CORS on web. Run on Android/iOS or open registrar site.");
  }
  const fn = registrarId && scrapers[registrarId] ? scrapers[registrarId] : null;
  if (fn) return fn(pan);

  // Default: Try the first available registrar just to show connectivity
  const first = REGISTRARS[0];
  return scrapers[first.id](pan);
}

export async function fetchRegistrarPage(registrarId) {
  if (Platform.OS === "web") {
    throw new Error("Fetching registrar page from web is blocked by CORS. Open in browser instead.");
  }
  const fn = scrapers[registrarId];
  if (!fn) throw new Error("Unknown registrar");
  return fn("PAN");
}
import axios from "axios";
import * as cheerio from "cheerio";
import { Platform } from "react-native";

/**
 * scrapeAllotment
 *
 * Implement your direct scraping here when you don't use a backend.
 * NOTE:
 * - On Web, most registrar sites block CORS, so this will likely fail in browser.
 *   Run on Android/iOS to bypass CORS, or provide a backend proxy later.
 * - Customize the target URL and parsing logic as per the registrar you use.
 *
 * @param {string} pan
 * @returns {Promise<object>} parsed result
 */
export async function scrapeAllotment(pan) {
  // EXAMPLE ONLY: replace with actual registrar endpoint and parameters.
  // Many registrars require POST with form data and/or CSRF/captcha.
  // e.g., const url = `https://registrar.example.com/check?pan=${encodeURIComponent(pan)}`;
  const url = `https://httpbin.org/anything?pan=${encodeURIComponent(pan)}`;

  try {
    const res = await axios.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Mobile; RN/Expo)",
        Accept: "text/html,application/json"
      }
    });

    // If JSON endpoint — return JSON directly
    if (typeof res.data === "object") {
      return { source: url, data: res.data };
    }

    // Otherwise parse HTML with cheerio
    const $ = cheerio.load(res.data);
    // TODO: Example parse — change selectors based on the page
    const title = $("title").text().trim();

    return {
      source: url,
      meta: { title },
      // TODO: Map actual allotment fields here
      allotment: null
    };
  } catch (e) {
    // Likely CORS on web. Provide a helpful error.
    if (Platform.OS === "web") {
      throw new Error(
        "Direct scraping blocked by CORS in web. Run on Android/iOS or configure a backend proxy."
      );
    }
    throw e;
  }
}
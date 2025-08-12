from fastapi import FastAPI, HTTPException, Body, Query
from fastapi.middleware.cors import CORSMiddleware
import httpx
from typing import List, Dict, Any, Optional
import re

app = FastAPI(title="IPO Checker Backend", openapi_url="/api/openapi.json", docs_url="/api/docs")

# CORS: allow all for development/debugging
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"]
    ,
    allow_headers=["*"]
)

# Known Indian mainboard IPO registrars (public status pages)
REGISTRARS: List[Dict[str, Any]] = [
    {
        "id": "kfintech",
        "name": "KFin Technologies",
        "statusPage": "https://kosmic.kfintech.com/ipostatus",
        "domains": ["kfintech.com", "kosmic.kfintech.com", "kprism.kfintech.com"],
    },
    {
        "id": "linkintime",
        "name": "Link Intime India",
        "statusPage": "https://linkintime.co.in/initial_offer/public-issues.html",
        "domains": ["linkintime.co.in"],
    },
    {
        "id": "bigshare",
        "name": "Bigshare Services",
        "statusPage": "https://ipo.bigshareonline.com/IPO_Status.html",
        "domains": ["bigshareonline.com", "ipo.bigshareonline.com", "www.bigshareonline.com"],
    },
    {
        "id": "cameo",
        "name": "Cameo Corporate Services",
        "statusPage": "https://ipo.cameoindia.com/",
        "domains": ["cameoindia.com", "ipo.cameoindia.com"],
    },
    {
        "id": "skylinerta",
        "name": "Skyline Financial Services",
        "statusPage": "https://www.skylinerta.com/ipo-allotment-status.php",
        "domains": ["skylinerta.com", "www.skylinerta.com"],
    },
]

ALLOWED_HOSTS = set()
for r in REGISTRARS:
    for d in r["domains"]:
        ALLOWED_HOSTS.add(d)


@app.get("/api/health")
async def health():
    return {"ok": True}


@app.get("/api/registrars")
async def list_registrars():
    return {"registrars": REGISTRARS}


def _host_from_url(url: str) -> str:
    m = re.match(r"^https?://([^/]+)", url.strip())
    if not m:
        return ""
    return m.group(1).lower()


@app.post("/api/proxy/fetch")
async def proxy_fetch(payload: Dict[str, Any] = Body(...)):
    """
    Safe proxy to bypass CORS from frontend.
    Whitelists known registrar hosts to prevent SSRF.

    payload example:
    {"url": "https://ipo.bigshareonline.com/IPO_Status.html", "method": "GET", "params": {..}, "headers": {..}, "data": {..}}
    """
    url = payload.get("url")
    method = (payload.get("method") or "GET").upper()
    headers = payload.get("headers") or {}
    params = payload.get("params") or None
    data = payload.get("data") or None

    if not url or not url.startswith("http"):
        raise HTTPException(status_code=400, detail="Invalid url")

    host = _host_from_url(url)
    if host not in ALLOWED_HOSTS:
        raise HTTPException(status_code=400, detail=f"Host not allowed: {host}")

    timeout = httpx.Timeout(20.0)
    async with httpx.AsyncClient(follow_redirects=True, timeout=timeout) as client:
        try:
            resp = await client.request(method, url, headers=headers, params=params, data=data)
        except httpx.RequestError as e:
            raise HTTPException(status_code=502, detail=str(e))

    content_type = resp.headers.get("content-type", "")
    body_text = resp.text

    return {
        "status": resp.status_code,
        "headers": {"content-type": content_type},
        "body": body_text,
        "final_url": str(resp.request.url),
    }


@app.get("/api/check")
async def check_allotment(pan: str = Query(..., min_length=8, max_length=12), registrar: Optional[str] = None):
    """
    Aggregated check endpoint. For now, returns placeholders and guidance since most registrars
    protect status endpoints with captchas/POST workflows.

    - If registrar provided, returns only that registrar's availability message.
    - Else returns entries for all known registrars.
    """
    pan_clean = pan.strip().upper()
    # Basic PAN format validation (len only; strict validation on client)
    if not pan_clean:
        raise HTTPException(status_code=400, detail="PAN required")

    targets = [r for r in REGISTRARS if (not registrar or r["id"] == registrar)]

    results = []
    for r in targets:
        results.append({
            "registrarId": r["id"],
            "registrarName": r["name"],
            "statusPage": r["statusPage"],
            "supported": False,
            "message": "Direct automated check often blocked (captcha/JS). Use /api/proxy/fetch to retrieve pages and parse client-side on native, or implement registrar-specific backend parsing.",
        })

    return {"pan": pan_clean, "results": results}
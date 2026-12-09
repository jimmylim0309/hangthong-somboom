/******************************************************************
 항텅솜분 관리자 인증 공통 모듈 (lib/auth.js)

 - 관리자 비밀번호는 코드에 두지 않고 Netlify 환경변수 ADMIN_PASSWORD 에서만 읽는다.
 - 세션 토큰은 서버에서만 만들 수 있는 HMAC 서명 토큰(기본 8시간)이다.
   토큰 서명 키는 ADMIN_SESSION_SECRET, 없으면 ADMIN_PASSWORD 에서 파생한다.
 - CORS 는 somboon.netlify.app 사이트(및 그 배포 프리뷰)만 허용한다.
******************************************************************/

const crypto = require("crypto");

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8시간
const ORIGIN_PATTERN = /^https:\/\/([a-z0-9-]+--)?somboon\.netlify\.app$/;

/* ---------------------------------------------------------------
   CORS / 응답
--------------------------------------------------------------- */

function allowedOrigin(event) {
  const headers = (event && event.headers) || {};
  const origin = headers.origin || headers.Origin || "";
  return ORIGIN_PATTERN.test(origin) ? origin : "";
}

function corsHeaders(event) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-admin-token",
    "X-Content-Type-Options": "nosniff",
  };
  // 허용된 사이트에서 온 요청에만 CORS 허용 헤더를 붙인다.
  const origin = allowedOrigin(event);
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function respond(event, statusCode, payload) {
  return {
    statusCode,
    headers: corsHeaders(event),
    body: JSON.stringify(payload ?? {}),
  };
}

function preflight(event) {
  return { statusCode: 204, headers: corsHeaders(event), body: "" };
}

function unauthorized(event) {
  return respond(event, 401, { error: "unauthorized" });
}

function methodNotAllowed(event) {
  return respond(event, 405, { error: "Method Not Allowed" });
}

/* ---------------------------------------------------------------
   유틸
--------------------------------------------------------------- */

function readJsonBody(event) {
  try {
    return JSON.parse((event && event.body) || "{}");
  } catch (err) {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 길이가 달라도 비교 시간이 드러나지 않도록 하는 문자열 비교
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a ?? ""));
  const bufB = Buffer.from(String(b ?? ""));
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufB, bufB);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/* ---------------------------------------------------------------
   관리자 비밀번호 / 세션 토큰
--------------------------------------------------------------- */

function adminPassword() {
  return process.env.ADMIN_PASSWORD || "";
}

function sessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET || "";
  if (secret) return secret;
  const password = adminPassword();
  return password ? "session:" + password : "";
}

function sign(value) {
  return crypto.createHmac("sha256", sessionSecret()).update(value).digest("base64url");
}

function createToken() {
  const expiresAt = String(Date.now() + SESSION_TTL_MS);
  return expiresAt + "." + sign(expiresAt);
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return false;
  if (!sessionSecret()) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expiresAt, signature] = parts;
  const expiresAtNumber = Number(expiresAt);
  if (!Number.isFinite(expiresAtNumber) || expiresAtNumber <= Date.now()) return false;
  return safeEqual(signature, sign(expiresAt));
}

function checkAdminPassword(input) {
  const password = adminPassword();
  if (!password || typeof input !== "string" || !input) return false;
  return safeEqual(input, password);
}

// 요청 헤더의 x-admin-token 이 유효한지 확인한다.
function isAdmin(event) {
  const headers = (event && event.headers) || {};
  return verifyToken(headers["x-admin-token"] || headers["X-Admin-Token"]);
}

module.exports = {
  SESSION_TTL_MS,
  corsHeaders,
  respond,
  preflight,
  unauthorized,
  methodNotAllowed,
  readJsonBody,
  sleep,
  safeEqual,
  createToken,
  verifyToken,
  checkAdminPassword,
  isAdmin,
};

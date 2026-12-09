/******************************************************************
 admin-auth
 POST { password }
 → 200 { token, expiresIn }  (관리자 세션 토큰)
 → 401 { error: "invalid_password" }

 관리자 비밀번호는 Netlify 환경변수 ADMIN_PASSWORD 로만 검증한다.
 코드·브라우저 어디에도 비밀번호 원문은 남지 않는다.
******************************************************************/

const auth = require("../../lib/auth");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return auth.preflight(event);
  if (event.httpMethod !== "POST") return auth.methodNotAllowed(event);

  const body = auth.readJsonBody(event);
  const password = body && typeof body.password === "string" ? body.password : "";

  if (!auth.checkAdminPassword(password)) {
    // 무차별 대입을 늦추기 위한 최소 지연
    await auth.sleep(500);
    return auth.respond(event, 401, { error: "invalid_password" });
  }

  return auth.respond(event, 200, {
    token: auth.createToken(),
    expiresIn: Math.floor(auth.SESSION_TTL_MS / 1000),
  });
};

/******************************************************************
 save-customer  (관리자 전용)
 POST 헤더 x-admin-token 필수
 body: { serial, name, phone, address, password }
******************************************************************/

const { createClient } = require("@supabase/supabase-js");
const auth = require("../../lib/auth");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return auth.preflight(event);
  if (event.httpMethod !== "POST") return auth.methodNotAllowed(event);

  if (!auth.isAdmin(event)) return auth.unauthorized(event);

  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return auth.respond(event, 500, { error: "server_error" });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const body = auth.readJsonBody(event) || {};

    // 저장할 컬럼만 골라서 넣는다 (임의 컬럼 주입 방지)
    const customerData = {
      serial: String(body.serial ?? "").trim(),
      name: String(body.name ?? "").trim(),
      phone: String(body.phone ?? "").replace(/[^0-9]/g, ""),
      address: String(body.address ?? "").trim(),
      password: String(body.password ?? ""),
    };

    if (!customerData.name || !customerData.phone) {
      return auth.respond(event, 400, { error: "invalid_customer" });
    }

    const { data, error } = await supabase
      .from("customers")
      .upsert([customerData])
      .select();

    if (error) {
      console.error("save-customer error:", error.message);
      return auth.respond(event, 400, { error: "save_failed" });
    }

    return auth.respond(event, 200, data);
  } catch (err) {
    console.error("save-customer error:", err.message);
    return auth.respond(event, 500, { error: "server_error" });
  }
};

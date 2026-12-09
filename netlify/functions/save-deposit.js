/******************************************************************
 save-deposit  (관리자 전용)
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

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return auth.respond(event, 400, { error: "invalid_amount" });
    }

    // DB의 created_at 컬럼으로 매핑되도록 수정
    const payload = {
      customer_id: body.customer_id || body.customerId,
      serial: body.serial || "",
      amount,
      memo: body.memo || body.note || "",
      created_at: body.date || body.created_at || new Date().toISOString(),
    };

    // id가 명시되어 넘어온 경우에만 포함 (수정 작업 시 사용)
    if (body.id) {
      payload.id = body.id;
    }

    const { data, error } = await supabase
      .from("deposits")
      .upsert([payload], { onConflict: "id" })
      .select();

    if (error) {
      console.error("save-deposit error:", error.message);
      return auth.respond(event, 400, { error: "save_failed" });
    }

    return auth.respond(event, 200, data);
  } catch (err) {
    console.error("save-deposit error:", err.message);
    return auth.respond(event, 500, { error: "server_error" });
  }
};

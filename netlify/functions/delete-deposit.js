/******************************************************************
 delete-deposit  (관리자 전용)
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

    if (!body.id) {
      return auth.respond(event, 400, { error: "invalid_id" });
    }

    const { error } = await supabase
      .from("deposits")
      .delete()
      .eq("id", body.id);

    if (error) {
      console.error("delete-deposit error:", error.message);
      return auth.respond(event, 400, { error: "delete_failed" });
    }

    return auth.respond(event, 200, { success: true });
  } catch (err) {
    console.error("delete-deposit error:", err.message);
    return auth.respond(event, 500, { error: "server_error" });
  }
};

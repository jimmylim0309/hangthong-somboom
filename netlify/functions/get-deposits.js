/******************************************************************
 get-deposits  (관리자 전용)
 GET ?serial= / ?customer_id=  헤더 x-admin-token 필수
******************************************************************/

const { createClient } = require("@supabase/supabase-js");
const auth = require("../../lib/auth");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return auth.preflight(event);

  if (!auth.isAdmin(event)) return auth.unauthorized(event);

  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return auth.respond(event, 500, { error: "server_error" });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const params = event.queryStringParameters || {};

    const serial = params.serial;
    const customerId = params.customer_id || params.customerId;

    let query = supabase
      .from("deposits")
      .select("*")
      .order("date", { ascending: false });

    if (serial) {
      query = query.eq("serial", serial);
    } else if (customerId) {
      query = query.eq("customer_id", customerId);
    }

    const { data, error } = await query;

    if (error) {
      console.error("get-deposits error:", error.message);
      return auth.respond(event, 400, { error: "query_failed" });
    }

    return auth.respond(event, 200, data || []);
  } catch (err) {
    console.error("get-deposits error:", err.message);
    return auth.respond(event, 500, { error: "server_error" });
  }
};

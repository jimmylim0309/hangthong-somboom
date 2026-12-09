/******************************************************************
 get-customers  (관리자 전용)
 GET  헤더 x-admin-token 필수 → 전체 고객 + 입금 내역

 인증이 없으면 401. 일반 고객은 customer-login 을 사용한다.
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

    // 1. 고객 목록 조회
    const { data: customers, error: custError } = await supabase
      .from("customers")
      .select("*");

    if (custError) throw custError;

    // 2. 입금 목록 전체 조회
    const { data: deposits, error: depError } = await supabase
      .from("deposits")
      .select("*");

    if (depError) throw depError;

    // 3. serial 또는 id 기준으로 deposits를 customers에 바인딩
    const result = (customers || []).map((customer) => {
      const customerDeposits = (deposits || []).filter(
        (d) =>
          String(d.customer_id) === String(customer.serial) ||
          String(d.customer_id) === String(customer.id) ||
          String(d.serial) === String(customer.serial)
      );

      return {
        ...customer,
        // app.js 호환을 위해 id가 없으면 serial을 id로 사용
        id: customer.id || customer.serial,
        deposits: customerDeposits,
      };
    });

    return auth.respond(event, 200, result);
  } catch (err) {
    console.error("get-customers error:", err.message);
    return auth.respond(event, 500, { error: "server_error" });
  }
};

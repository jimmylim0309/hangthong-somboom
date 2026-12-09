/******************************************************************
 delete-customer  (관리자 전용)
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
    const id = body.id;

    if (!id) {
      return auth.respond(event, 400, { error: "invalid_id" });
    }

    // 1. 외래 키 제약조건 방지를 위해 해당 고객의 입금 내역 먼저 삭제
    const { error: depositBySerialError } = await supabase
      .from("deposits")
      .delete()
      .eq("serial", id);

    if (
      depositBySerialError &&
      !depositBySerialError.message.includes("does not exist")
    ) {
      console.error("입금 내역(serial) 삭제 오류:", depositBySerialError.message);
      return auth.respond(event, 500, { error: "delete_failed" });
    }

    const { error: depositByCustomerIdError } = await supabase
      .from("deposits")
      .delete()
      .eq("customer_id", id);

    if (
      depositByCustomerIdError &&
      !depositByCustomerIdError.message.includes("does not exist")
    ) {
      console.error(
        "입금 내역(customer_id) 삭제 오류:",
        depositByCustomerIdError.message
      );
      return auth.respond(event, 500, { error: "delete_failed" });
    }

    // 2. 고객 테이블에서 해당 고객 삭제 (customers 테이블의 기본 키는 serial 컬럼)
    const { error: customerError } = await supabase
      .from("customers")
      .delete()
      .eq("serial", id);

    if (customerError) {
      console.error("고객 삭제 오류:", customerError.message);
      return auth.respond(event, 500, { error: "delete_failed" });
    }

    return auth.respond(event, 200, { success: true, deletedId: id });
  } catch (err) {
    console.error("delete-customer error:", err.message);
    return auth.respond(event, 500, { error: "server_error" });
  }
};

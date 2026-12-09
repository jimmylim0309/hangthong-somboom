/******************************************************************
 customer-login
 POST { phone, password }
 → 200  본인 1건의 고객 정보 + 본인 입금 내역만
 → 401  { error: "invalid_credentials" }

 일반 고객 조회용. 전체 고객 목록은 절대 내려주지 않는다.
 전화번호와 비밀번호가 모두 일치할 때 그 고객 1명의 데이터만 반환한다.
******************************************************************/

const { createClient } = require("@supabase/supabase-js");
const auth = require("../../lib/auth");

const digits = (value) => String(value ?? "").replace(/[^0-9]/g, "");

async function findCustomer(supabase, phone) {
  // 1) 전화번호가 숫자만 저장된 경우 바로 조회
  const { data: exact, error: exactError } = await supabase
    .from("customers")
    .select("*")
    .eq("phone", phone)
    .limit(2);

  if (exactError) throw exactError;
  if (exact && exact.length === 1) return exact[0];

  // 2) 하이픈 등이 섞여 저장된 예전 데이터를 위해 서버에서만 정규화 비교
  const { data: all, error: allError } = await supabase
    .from("customers")
    .select("*");

  if (allError) throw allError;
  const matches = (all || []).filter((customer) => digits(customer.phone) === phone);
  return matches.length === 1 ? matches[0] : null;
}

async function findDeposits(supabase, customer) {
  const ids = [customer.serial, customer.id]
    .filter((value) => value !== undefined && value !== null && value !== "")
    .map(String);

  let deposits = [];
  const seen = new Set();

  if (ids.length) {
    const { data, error } = await supabase
      .from("deposits")
      .select("*")
      .in("customer_id", ids);
    if (error) throw error;
    (data || []).forEach((deposit) => {
      deposits.push(deposit);
      seen.add(String(deposit.id));
    });
  }

  if (customer.serial !== undefined && customer.serial !== null && customer.serial !== "") {
    const { data, error } = await supabase
      .from("deposits")
      .select("*")
      .eq("serial", String(customer.serial));
    if (!error) {
      (data || []).forEach((deposit) => {
        if (!seen.has(String(deposit.id))) {
          deposits.push(deposit);
          seen.add(String(deposit.id));
        }
      });
    }
  }

  return deposits;
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return auth.preflight(event);
  if (event.httpMethod !== "POST") return auth.methodNotAllowed(event);

  const body = auth.readJsonBody(event) || {};
  const phone = digits(body.phone);
  const password = typeof body.password === "string" ? body.password : "";

  if (phone.length < 6 || !password) {
    await auth.sleep(400);
    return auth.respond(event, 401, { error: "invalid_credentials" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return auth.respond(event, 500, { error: "server_error" });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey);
    const customer = await findCustomer(supabase, phone);

    if (!customer || !auth.safeEqual(String(customer.password ?? ""), password)) {
      await auth.sleep(400);
      return auth.respond(event, 401, { error: "invalid_credentials" });
    }

    const deposits = await findDeposits(supabase, customer);
    const { password: _password, ...safeCustomer } = customer;

    return auth.respond(event, 200, {
      ...safeCustomer,
      id: customer.id || customer.serial,
      deposits,
    });
  } catch (err) {
    console.error("customer-login error:", err.message);
    return auth.respond(event, 500, { error: "server_error" });
  }
};

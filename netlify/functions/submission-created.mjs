const FORM = "free-signup";
const KIT_URL = "https://justinjoshi.com/free/kit/";
const FROM = "Justin Joshi <justin@justinjoshi.com>";
const REPLY_TO = "justinjoshi@proton.me";
const SUBJECT = "Your free content system";
const TEXT = `Hey,

Congrats, you're in. My free content system is right here:

${KIT_URL}

Justin
`;

export function welcomeEmail(to) {
  return { from: FROM, to: [to], reply_to: REPLY_TO, subject: SUBJECT, text: TEXT };
}

export async function sendWelcome(payload, apiKey) {
  const formName = payload?.form_name ?? payload?.data?.["form-name"];
  if (formName !== FORM) return "skipped";
  const to = String(payload?.data?.email ?? payload?.email ?? "").trim();
  if (!to.includes("@")) {
    console.error("welcome email: no address in submission");
    return "no-address";
  }
  if (!apiKey) {
    console.error("welcome email: RESEND_API_KEY is not set");
    return "no-key";
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(welcomeEmail(to)),
    });
    if (!res.ok) {
      console.error(`welcome email: Resend answered ${res.status} ${await res.text()}`);
      return "failed";
    }
    return "sent";
  } catch (err) {
    console.error(`welcome email: send failed: ${err}`);
    return "failed";
  }
}

export default async (req) => {
  let payload;
  try {
    ({ payload } = await req.json());
  } catch (err) {
    console.error(`welcome email: unreadable event body: ${err}`);
    return new Response(null, { status: 204 });
  }
  await sendWelcome(payload, process.env.RESEND_API_KEY);
  return new Response(null, { status: 204 });
};

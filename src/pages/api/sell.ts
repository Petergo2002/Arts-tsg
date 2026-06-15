import type { APIRoute } from "astro";

const MAX_IMAGES = 4;
const MAX_TOTAL_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const POST: APIRoute = async ({ request }) => {
  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Formuläret kunde inte läsas." }, { status: 400 });
  }

  const submission = readSubmission(formData);
  const validationError = validateSubmission(submission);

  if (validationError) {
    return Response.json({ error: validationError }, { status: 400 });
  }

  if (submission.company) {
    return Response.json({ ok: true });
  }

  const images = formData
    .getAll("images")
    .filter((value): value is File => value instanceof File && value.size > 0);

  if (images.length > MAX_IMAGES) {
    return Response.json(
      { error: `Du kan skicka högst ${MAX_IMAGES} bilder.` },
      { status: 400 },
    );
  }

  if (images.some((image) => !ALLOWED_IMAGE_TYPES.has(image.type))) {
    return Response.json(
      { error: "Bilderna måste vara JPG, PNG eller WebP." },
      { status: 400 },
    );
  }

  const totalImageBytes = images.reduce((sum, image) => sum + image.size, 0);
  if (totalImageBytes > MAX_TOTAL_IMAGE_BYTES) {
    return Response.json(
      { error: "Bilderna är för stora tillsammans. Maxgränsen är 3 MB." },
      { status: 400 },
    );
  }

  const resendApiKey = import.meta.env.RESEND_API_KEY;
  const recipient = import.meta.env.SELL_SUBMISSIONS_TO || "hej@artstcg.se";
  const sender =
    import.meta.env.SELL_SUBMISSIONS_FROM ||
    "Arts Tcg <onboarding@resend.dev>";

  if (!resendApiKey) {
    return Response.json(
      {
        error: "E-postleveransen är inte konfigurerad.",
        fallbackUrl: createMailtoUrl(recipient, submission),
      },
      { status: 503 },
    );
  }

  try {
    const attachments = await Promise.all(
      images.map(async (image) => ({
        filename: safeFilename(image.name),
        content: arrayBufferToBase64(await image.arrayBuffer()),
      })),
    );

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        from: sender,
        to: [recipient],
        reply_to: submission.email,
        subject: `Ny säljförfrågan: ${saleTypeLabel(submission.saleType)} från ${submission.name}`,
        text: createPlainText(submission),
        html: createHtml(submission),
        attachments,
        tags: [{ name: "source", value: "sell-form" }],
      }),
    });

    if (!response.ok) {
      const details = await response.text();
      console.error("Resend rejected sell submission:", response.status, details);
      throw new Error("Email delivery failed.");
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error("Unable to deliver sell submission:", error);
    return Response.json(
      {
        error: "Förfrågan kunde inte skickas just nu.",
        fallbackUrl: createMailtoUrl(recipient, submission),
      },
      { status: 502 },
    );
  }
};

type Submission = ReturnType<typeof readSubmission>;

function readSubmission(formData: FormData) {
  const get = (key: string) => String(formData.get(key) || "").trim();

  return {
    saleType: get("saleType"),
    cards: get("cards"),
    cardCount: get("cardCount"),
    condition: get("condition"),
    expectation: get("expectation"),
    handoff: get("handoff"),
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    city: get("city"),
    consent: get("consent"),
    company: get("company"),
    startedAt: Number(get("startedAt")),
  };
}

function validateSubmission(submission: Submission) {
  if (!["single", "multiple", "collection"].includes(submission.saleType)) {
    return "Välj om du vill sälja ett kort, flera kort eller en samling.";
  }

  if (submission.cards.length < 10 || submission.cards.length > 3000) {
    return "Beskriv korten med minst 10 och högst 3000 tecken.";
  }

  if (submission.name.length < 2 || submission.name.length > 120) {
    return "Ange ditt namn.";
  }

  if (
    submission.email.length > 180 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submission.email)
  ) {
    return "Ange en giltig e-postadress.";
  }

  if (submission.phone.length > 40 || submission.city.length > 120) {
    return "Kontrollera telefonnummer och ort.";
  }

  if (submission.expectation.length > 300) {
    return "Prisbilden får innehålla högst 300 tecken.";
  }

  if (!["shipping", "meeting"].includes(submission.handoff)) {
    return "Välj hur du helst vill lämna över korten.";
  }

  if (submission.consent !== "yes") {
    return "Du behöver godkänna att vi kontaktar dig.";
  }

  if (
    !Number.isFinite(submission.startedAt) ||
    Date.now() - submission.startedAt < 1500
  ) {
    return "Formuläret skickades för snabbt. Försök igen.";
  }

  return null;
}

function createPlainText(submission: Submission) {
  return [
    "Ny säljförfrågan via artstcg.se",
    "",
    `Typ: ${saleTypeLabel(submission.saleType)}`,
    `Kort: ${submission.cards}`,
    `Antal: ${submission.cardCount || "Ej angivet"}`,
    `Skick: ${conditionLabel(submission.condition)}`,
    `Prisbild/övrigt: ${submission.expectation || "Ej angivet"}`,
    `Överlämning: ${handoffLabel(submission.handoff)}`,
    "",
    `Namn: ${submission.name}`,
    `E-post: ${submission.email}`,
    `Telefon: ${submission.phone || "Ej angivet"}`,
    `Ort: ${submission.city || "Ej angivet"}`,
  ].join("\n");
}

function createHtml(submission: Submission) {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:8px 16px 8px 0;color:#73736f;vertical-align:top">${escapeHtml(label)}</td><td style="padding:8px 0;color:#111;vertical-align:top">${escapeHtml(value)}</td></tr>`;

  return `
    <div style="font-family:Arial,sans-serif;max-width:680px;margin:0 auto;padding:32px;color:#111">
      <p style="font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#758600">Arts Tcg · Säljförfrågan</p>
      <h1 style="font-size:32px;line-height:1.05;margin:12px 0 24px">Ny samling att bedöma.</h1>
      <table style="width:100%;border-collapse:collapse">
        ${row("Typ", saleTypeLabel(submission.saleType))}
        ${row("Kort", submission.cards)}
        ${row("Antal", submission.cardCount || "Ej angivet")}
        ${row("Skick", conditionLabel(submission.condition))}
        ${row("Prisbild/övrigt", submission.expectation || "Ej angivet")}
        ${row("Överlämning", handoffLabel(submission.handoff))}
      </table>
      <hr style="border:0;border-top:1px solid #ddd;margin:28px 0">
      <table style="width:100%;border-collapse:collapse">
        ${row("Namn", submission.name)}
        ${row("E-post", submission.email)}
        ${row("Telefon", submission.phone || "Ej angivet")}
        ${row("Ort", submission.city || "Ej angivet")}
      </table>
    </div>
  `;
}

function createMailtoUrl(recipient: string, submission: Submission) {
  const subject = `Säljförfrågan: ${saleTypeLabel(submission.saleType)}`;
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(createPlainText(submission))}`;
}

function saleTypeLabel(value: string) {
  return (
    {
      single: "Ett kort",
      multiple: "Flera kort",
      collection: "En samling",
    }[value] || value
  );
}

function conditionLabel(value: string) {
  return (
    {
      unknown: "Osäkert",
      excellent: "Mycket fint skick",
      good: "Bra, mindre slitage",
      played: "Tydligt använt",
      mixed: "Blandat skick",
    }[value] || value
  );
}

function handoffLabel(value: string) {
  return value === "meeting"
    ? "Personlig överlämning"
    : "Kan skicka med frakt";
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character] || character,
  );
}

function safeFilename(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "pokemonkort.jpg";
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";

  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }

  return btoa(binary);
}

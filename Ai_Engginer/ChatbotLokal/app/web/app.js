const form = document.querySelector("#chat-form");
const question = document.querySelector("#question");
const days = document.querySelector("#days");
const asOf = document.querySelector("#as-of");
const apiKey = document.querySelector("#api-key");
const output = document.querySelector("#output");
const status = document.querySelector("#status");
const chatResult = document.querySelector("#chat-result");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.textContent = "Mengklasifikasikan...";
  output.textContent = "{}";
  chatResult.textContent = "";

  const headers = {"Content-Type": "application/json"};
  if (apiKey.value.trim()) headers["X-API-Key"] = apiKey.value.trim();

  try {
    const response = await fetch("/api/v1/chat", {
      method: "POST",
      headers,
      body: JSON.stringify({
        question: question.value,
        days: Number(days.value),
        ...(asOf.value ? {as_of: asOf.value} : {}),
      }),
    });
    const body = await response.json();
    output.textContent = JSON.stringify(body, null, 2);
    status.textContent = `HTTP ${response.status}`;

    if (!response.ok) {
      chatResult.textContent = body.message || "Request gagal.";
      chatResult.className = "chat-result error";
      return;
    }

    chatResult.innerHTML = `
      <p class="answer-text">${escapeHtml(body.answer)}</p>
      <strong>${escapeHtml(body.intent)}</strong>
      <span>Confidence: ${body.confidence}</span>
      <p>${escapeHtml(body.alasan)}</p>
      <small>Rute: ${escapeHtml(body.rute)}</small>
    `;
    chatResult.className = "chat-result success";
  } catch (error) {
    status.textContent = "Gagal menghubungi API";
    output.textContent = String(error);
    chatResult.textContent = "Tidak dapat menghubungi API.";
    chatResult.className = "chat-result error";
  }
});

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

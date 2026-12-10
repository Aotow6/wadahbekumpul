const form = document.querySelector("#chat-form");
const questionInput = document.querySelector("#question");
const apiKeyInput = document.querySelector("#api-key");
const daysInput = document.querySelector("#days");
const messages = document.querySelector("#messages");
const sendButton = document.querySelector("#send-button");
const clearButton = document.querySelector("#clear-chat");
const questionCount = document.querySelector("#question-count");

const initialMessage = messages.innerHTML;

function addMessage(text, kind, meta = "") {
  const article = document.createElement("article");
  article.className = `message ${kind}-message`;

  if (kind !== "user") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = kind === "error" ? "!" : "✳";
    article.append(avatar);
  }

  const content = document.createElement("div");
  content.className = "message-content";
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  content.append(paragraph);

  if (meta) {
    const detail = document.createElement("span");
    detail.className = "message-meta";
    detail.textContent = meta;
    content.append(detail);
  }

  article.append(content);
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
  return article;
}

questionInput.addEventListener("input", () => {
  questionCount.textContent = `${questionInput.value.length}/2000 karakter`;
});

daysInput.addEventListener("change", () => {
  questionCount.textContent = `Jawaban menggunakan data ${daysInput.value} hari terakhir`;
});

clearButton.addEventListener("click", () => {
  messages.innerHTML = initialMessage;
  questionInput.focus();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = questionInput.value.trim();
  const apiKey = apiKeyInput.value.trim();

  if (!question) {
    questionInput.focus();
    return;
  }
  if (!apiKey) {
    document.querySelector("#settings").open = true;
    apiKeyInput.focus();
    addMessage("Masukkan CHATBOT_API_KEY terlebih dahulu di Pengaturan API.", "error");
    return;
  }

  addMessage(question, "user");
  questionInput.value = "";
  questionCount.textContent = `Jawaban menggunakan data ${daysInput.value} hari terakhir`;
  sendButton.disabled = true;
  const typing = addMessage("Sedang mengambil data dan menyiapkan jawaban...", "typing");

  try {
    const response = await fetch("/api/v1/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({ question, days: Number(daysInput.value) }),
    });
    const result = await response.json().catch(() => ({}));
    typing.remove();

    if (!response.ok) {
      throw new Error(result.message || `Request gagal (HTTP ${response.status}).`);
    }

    const period = result.data_period;
    const meta = period
      ? `Data ${period.start} – ${period.end} · ${period.days} hari`
      : "Jawaban dari chatbot";
    addMessage(result.answer || "API tidak mengembalikan jawaban.", "assistant", meta);
  } catch (error) {
    typing.remove();
    addMessage(error.message || "Tidak dapat menghubungi API chatbot.", "error");
  } finally {
    sendButton.disabled = false;
    questionInput.focus();
  }
});

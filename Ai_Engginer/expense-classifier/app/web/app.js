const descriptionInput = document.querySelector("#description");
const amountInput = document.querySelector("#amount");
const dateInput = document.querySelector("#expense-date");
const materialInput = document.querySelector("#material-name");
const packageCountInput = document.querySelector("#package-count");
const packageContentInput = document.querySelector("#package-content");
const unitInput = document.querySelector("#unit");
const apiKeyInput = document.querySelector("#classifier-api-key");
const descriptionCount = document.querySelector("#description-count");
const apiStatus = document.querySelector("#ai-status");
const reasonText = document.querySelector("#category-reason");
const summaryReason = document.querySelector("#summary-reason");
const confidenceValue = document.querySelector("#confidence-value");
const confidenceBar = document.querySelector("#confidence-bar");
const hppWarning = document.querySelector("#hpp-warning");
const itemPanel = document.querySelector("#item-panel");
const payloadPreview = document.querySelector("#payload-preview");
const toast = document.querySelector("#toast");

const editableFields = {
  amount: amountInput,
  date: dateInput,
  material_name: materialInput,
  package_count: packageCountInput,
  content_per_package: packageContentInput,
  unit: unitInput,
};
const touchedFields = new Set();
const autoFilledFields = new Set();
let selectedPayment = "Tidak dicatat";
let paymentTouched = false;
let categoryTouched = false;
let currentCategory = "";
let requestNumber = 0;
let debounceTimer;
let toastTimer;
let activeRequest;
const materialFields = new Set([
  "material_name",
  "package_count",
  "content_per_package",
  "unit",
]);

const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Makassar" }).format(new Date());
dateInput.value = today;
document.querySelector("#today-label").textContent = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Makassar",
}).format(new Date());

function setStatus(message, state) {
  apiStatus.className = `ai-status ${state}`;
  apiStatus.innerHTML = `<span class="status-spark" aria-hidden="true">✳</span> ${message}`;
}

function updateCategory(category, isAiSuggestion) {
  if (!categoryTouched || !isAiSuggestion) {
    currentCategory = category || "";
    document.querySelectorAll(".category-chip").forEach((chip) => {
      const selected = chip.dataset.category === currentCategory;
      chip.classList.toggle("selected", selected);
      chip.setAttribute("aria-pressed", String(selected));
    });
    const isMaterialCategory = currentCategory === "Bahan Baku";
    itemPanel.hidden = !isMaterialCategory;
    hppWarning.hidden = currentCategory !== "Bahan Baku";
  }
}

function currentPayload() {
  const amount = amountInput.value === "" ? null : Number(amountInput.value);
  const isMaterialCategory = currentCategory === "Bahan Baku";
  return {
    description: descriptionInput.value.trim(),
    amount,
    date: dateInput.value || null,
    category: currentCategory || null,
    material_name: isMaterialCategory ? materialInput.value.trim() || null : null,
    package_count: isMaterialCategory && packageCountInput.value ? Number(packageCountInput.value) : null,
    content_per_package: isMaterialCategory && packageContentInput.value ? Number(packageContentInput.value) : null,
    unit: isMaterialCategory ? unitInput.value || null : null,
    payment_method: selectedPayment,
  };
}

function refreshPayload() {
  payloadPreview.textContent = JSON.stringify(currentPayload(), null, 2);
}

function applySuggestion(suggestion) {
  updateCategory(suggestion.category, true);
  reasonText.textContent = suggestion.reason;
  reasonText.hidden = false;
  summaryReason.textContent = suggestion.reason;

  const confidence = Math.round(suggestion.category_confidence * 100);
  confidenceValue.textContent = `${confidence}%`;
  confidenceBar.style.width = `${confidence}%`;
  confidenceBar.style.background = confidence >= 75 ? "#4c8c59" : confidence >= 50 ? "#d39a43" : "#c8614c";

  for (const [fieldName, field] of Object.entries(editableFields)) {
    const value = suggestion[fieldName];
    if (materialFields.has(fieldName) && currentCategory !== "Bahan Baku") continue;
    if (touchedFields.has(fieldName) || value === null || value === undefined || value === "") {
      continue;
    }
    field.value = value;
    autoFilledFields.add(fieldName);
  }

  if (!paymentTouched && suggestion.payment_method) {
    selectedPayment = suggestion.payment_method;
    updatePaymentButtons();
  }
  refreshPayload();
}

function updatePaymentButtons() {
  document.querySelectorAll(".payment-chip").forEach((button) => {
    const selected = button.dataset.payment === selectedPayment;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2500);
}

function resetAutoFilledFields() {
  for (const fieldName of autoFilledFields) {
    if (!touchedFields.has(fieldName)) {
      editableFields[fieldName].value = fieldName === "date" ? today : "";
    }
  }
  autoFilledFields.clear();
  if (!categoryTouched) updateCategory("", true);
  if (!paymentTouched) {
    selectedPayment = "Tidak dicatat";
    updatePaymentButtons();
  }
  reasonText.hidden = true;
  summaryReason.textContent = "Menunggu saran dari Gemini...";
  confidenceValue.textContent = "—";
  confidenceBar.style.width = "0";
  refreshPayload();
}

for (const [fieldName, field] of Object.entries(editableFields)) {
  field.addEventListener("input", () => {
    touchedFields.add(fieldName);
    refreshPayload();
  });
  field.addEventListener("change", () => {
    touchedFields.add(fieldName);
    refreshPayload();
  });
}

document.querySelectorAll(".category-chip").forEach((button) => {
  button.addEventListener("click", () => {
    categoryTouched = true;
    updateCategory(button.dataset.category, false);
    refreshPayload();
  });
});

document.querySelectorAll(".payment-chip").forEach((button) => {
  button.addEventListener("click", () => {
    paymentTouched = true;
    selectedPayment = button.dataset.payment;
    updatePaymentButtons();
    refreshPayload();
  });
});

descriptionInput.addEventListener("input", () => {
  descriptionCount.textContent = `${descriptionInput.value.length}/300`;
  clearTimeout(debounceTimer);
  const requestId = ++requestNumber;
  if (activeRequest) activeRequest.abort();
  categoryTouched = false;
  resetAutoFilledFields();

  const description = descriptionInput.value.trim();
  if (description.length < 2) {
    setStatus("Menunggu catatan", "idle");
    summaryReason.textContent = "Mulai mengetik untuk menerima saran kategori.";
    return;
  }

  setStatus("Menyiapkan saran...", "loading");
  debounceTimer = setTimeout(() => classifyDescription(description, requestId), 700);
});

apiKeyInput.addEventListener("change", () => {
  const description = descriptionInput.value.trim();
  if (description.length < 2) return;
  const requestId = ++requestNumber;
  clearTimeout(debounceTimer);
  if (activeRequest) activeRequest.abort();
  classifyDescription(description, requestId);
});

async function classifyDescription(description, requestId) {
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) {
    setStatus("API key diperlukan", "error");
    summaryReason.textContent = "Masukkan CLASSIFIER_API_KEY untuk meminta saran.";
    return;
  }

  activeRequest = new AbortController();
  try {
    const response = await fetch("/api/v1/expenses/classify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      signal: activeRequest.signal,
      body: JSON.stringify({ description }),
    });
    const result = await response.json().catch(() => ({}));
    if (requestId !== requestNumber) return;
    if (!response.ok) throw new Error(result.message || `Request gagal (HTTP ${response.status}).`);

    applySuggestion(result.data);
    setStatus("Saran siap ditinjau", "done");
  } catch (error) {
    if (error.name === "AbortError" || requestId !== requestNumber) return;
    setStatus("Klasifikasi gagal", "error");
    summaryReason.textContent = error.message || "Tidak dapat menghubungi API klasifikasi.";
  }
}

document.querySelector("#copy-payload").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(currentPayload(), null, 2));
    showToast("Data draf disalin.");
  } catch {
    showToast("Clipboard tidak tersedia di browser ini.");
  }
});

refreshPayload();

import { GoogleGenAI, Type } from "@google/genai";

// UI elements
const symptomsInput = document.getElementById("symptoms-input") as HTMLTextAreaElement;
const analyzeButton = document.getElementById("analyze-button") as HTMLButtonElement;
const loadingIndicator = document.getElementById("loading-indicator") as HTMLDivElement;
const resultsSection = document.getElementById("results-section") as HTMLDivElement;
const disclaimerContainer = document.getElementById("disclaimer-container") as HTMLDivElement;
const conditionsContainer = document.getElementById("conditions-container") as HTMLDivElement;
const errorContainer = document.getElementById("error-container") as HTMLDivElement;
const buttonText = analyzeButton.querySelector(".button-text") as HTMLSpanElement;

// Image upload elements
const imageInput = document.getElementById("image-input") as HTMLInputElement;
const imageUploadContainer = document.getElementById("image-upload-container") as HTMLDivElement;
const imagePreviewContainer = document.getElementById("image-preview-container") as HTMLDivElement;
const imagePreview = document.getElementById("image-preview") as HTMLImageElement;
const removeImageBtn = document.getElementById("remove-image-btn") as HTMLButtonElement;

let ai: GoogleGenAI;
let uploadedImage: { mimeType: string; data: string } | null = null;

// Initialize AI
function initializeAi() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    showError("Missing API key. Please set VITE_GEMINI_API_KEY in .env.local.");
    return;
  }

  ai = new GoogleGenAI({ apiKey });
}

// Show/hide loading state
function setLoading(isLoading: boolean) {
  analyzeButton.disabled = isLoading;
  buttonText.textContent = isLoading ? "Analyzing..." : "Analyze Symptoms";
  loadingIndicator.classList.toggle("hidden", !isLoading);
  if (isLoading) {
    resultsSection.classList.add("hidden");
    errorContainer.classList.add("hidden");
  }
}

// Show error
function showError(message: string) {
  errorContainer.textContent = message;
  errorContainer.classList.remove("hidden");
  resultsSection.classList.add("hidden");
}

// Render AI results
function renderResults(data: any) {
  if (!data?.disclaimer || !Array.isArray(data.conditions)) {
    showError("Unexpected response. Please try again.");
    return;
  }

  disclaimerContainer.innerHTML = `<strong>Disclaimer:</strong> ${data.disclaimer}`;
  conditionsContainer.innerHTML = "";

  data.conditions.forEach((condition: any) => {
    const card = document.createElement("div");
    card.className = "condition-card";
    card.innerHTML = `
      <h3>${condition.name}</h3>
      <p><strong class="label">Description:</strong> ${condition.description}</p>
      <p><strong class="label">Next Steps:</strong> ${condition.nextSteps}</p>
    `;
    conditionsContainer.appendChild(card);
  });

  resultsSection.classList.remove("hidden");
}

// Handle AI call
async function handleAnalyzeClick() {
  if (!ai) return showError("AI service is not initialized.");
  const prompt = symptomsInput.value.trim();
  if (!prompt) return showError("Please describe your symptoms.");

  setLoading(true);

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      disclaimer: { type: Type.STRING },
      conditions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            nextSteps: { type: Type.STRING },
          },
          required: ["name", "description", "nextSteps"],
        },
      },
    },
    required: ["disclaimer", "conditions"],
  };

  try {
    const contents = {
      parts: [
        { text: `Symptoms: ${prompt}` },
        ...(uploadedImage ? [{ inlineData: uploadedImage }] : []),
      ],
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction:
          "You are a helpful health assistant suggesting possible conditions based on user input. Do not provide medical advice. Format as JSON.",
        responseMimeType: "application/json",
        responseSchema,
      },
    });

    const data = JSON.parse(response.text.trim());
    renderResults(data);
  } catch (err) {
    console.error("Gemini API Error:", err);
    showError("AI failed to analyze symptoms. Try again later.");
  } finally {
    setLoading(false);
  }
}

// Handle image upload
function handleImageUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file || !file.type.startsWith("image/")) {
    showError("Please select a valid image file.");
    return;
  }

  const reader = new FileReader();
  reader.onloadend = () => {
    const base64 = reader.result as string;
    const [header, data] = base64.split(";base64,");
    const mimeType = header.split(":")[1];

    uploadedImage = { mimeType, data };
    imagePreview.src = base64;
    imagePreviewContainer.classList.remove("hidden");
    imageUploadContainer.classList.add("hidden");
  };

  reader.readAsDataURL(file);
}

// Remove image
function handleRemoveImage() {
  uploadedImage = null;
  imageInput.value = "";
  imagePreview.src = "#";
  imagePreviewContainer.classList.add("hidden");
  imageUploadContainer.classList.remove("hidden");
}

// Init all
document.addEventListener("DOMContentLoaded", () => {
  initializeAi();
  analyzeButton.addEventListener("click", handleAnalyzeClick);
  imageInput.addEventListener("change", handleImageUpload);
  removeImageBtn.addEventListener("click", handleRemoveImage);
});

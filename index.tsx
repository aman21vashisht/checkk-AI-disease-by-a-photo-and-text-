import { GoogleGenAI, Type } from "@google/genai";

// DOM Elements
const symptomsInput = document.getElementById('symptoms-input') as HTMLTextAreaElement;
const analyzeButton = document.getElementById('analyze-button') as HTMLButtonElement;
const loadingIndicator = document.getElementById('loading-indicator') as HTMLDivElement;
const resultsSection = document.getElementById('results-section') as HTMLDivElement;
const disclaimerContainer = document.getElementById('disclaimer-container') as HTMLDivElement;
const conditionsContainer = document.getElementById('conditions-container') as HTMLDivElement;
const errorContainer = document.getElementById('error-container') as HTMLDivElement;
const buttonText = analyzeButton.querySelector('.button-text') as HTMLSpanElement;

// Image Upload Elements
const imageInput = document.getElementById('image-input') as HTMLInputElement;
const imageUploadContainer = document.getElementById('image-upload-container') as HTMLDivElement;
const imagePreviewContainer = document.getElementById('image-preview-container') as HTMLDivElement;
const imagePreview = document.getElementById('image-preview') as HTMLImageElement;
const removeImageBtn = document.getElementById('remove-image-btn') as HTMLButtonElement;

let ai: GoogleGenAI;
let uploadedImage: { mimeType: string; data: string } | null = null;

/**
 * Initializes the Gemini AI client.
 */
function initializeAi() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    showError("API key not found. Please set VITE_GEMINI_API_KEY in .env.local.");
    console.error("Missing Gemini API key");
    return;
  }

  ai = new GoogleGenAI({ apiKey });
}

/**
 * Toggles loading state in UI
 */
function setLoading(isLoading: boolean) {
  analyzeButton.disabled = isLoading;
  buttonText.textContent = isLoading ? 'Analyzing...' : 'Analyze Symptoms';
  loadingIndicator.classList.toggle('hidden', !isLoading);
  if (isLoading) {
    resultsSection.classList.add('hidden');
    errorContainer.classList.add('hidden');
  }
}

/**
 * Show error on screen
 */
function showError(message: string) {
  errorContainer.textContent = message;
  errorContainer.classList.remove('hidden');
  resultsSection.classList.add('hidden');
}

/**
 * Render AI result
 */
function renderResults(data: any) {
  if (!data || !data.disclaimer || !data.conditions) {
    showError("Invalid AI response. Please try again.");
    return;
  }

  disclaimerContainer.innerHTML = `<strong>Disclaimer:</strong> ${data.disclaimer}`;
  conditionsContainer.innerHTML = "";

  if (data.conditions.length > 0) {
    for (const condition of data.conditions) {
      const card = document.createElement("div");
      card.className = "condition-card";
      card.innerHTML = `
        <h3>${condition.name}</h3>
        <p><strong class="label">Description:</strong> ${condition.description}</p>
        <p><strong class="label">Next Steps:</strong> ${condition.nextSteps}</p>
      `;
      conditionsContainer.appendChild(card);
    }
  } else {
    conditionsContainer.innerHTML = `<p>No conditions identified. Consult a doctor.</p>`;
  }

  resultsSection.classList.remove('hidden');
}

/**
 * Analyze symptoms on click
 */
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
          required: ["name", "description", "nextSteps"]
        }
      }
    },
    required: ["disclaimer", "conditions"]
  };

  try {
    const content = {
      parts: [
        { text: `Symptoms: ${prompt}` },
        ...(uploadedImage ? [{ inlineData: uploadedImage }] : [])
      ]
    };

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: content,
      config: {
        systemInstruction: "You are a health assistant suggesting possible conditions based on text and image. Never give diagnoses. Use JSON format.",
        responseMimeType: "application/json",
        responseSchema,
      }
    });

    const data = JSON.parse(response.text.trim());
    renderResults(data);
  } catch (err) {
    console.error("AI error:", err);
    showError("AI failed to process. Try again later.");
  } finally {
    setLoading(false);
  }
}

/**
 * Image Upload Handler
 */
function handleImageUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file || !file.type.startsWith("image/")) {
    showError("Please select a valid image.");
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

/**
 * Remove Image
 */
function handleRemoveImage() {
  uploadedImage = null;
  imageInput.value = '';
  imagePreview.src = '#';
  imagePreviewContainer.classList.add("hidden");
  imageUploadContainer.classList.remove("hidden");
}

// Init on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  initializeAi();
  analyzeButton.addEventListener('click', handleAnalyzeClick);
  imageInput.addEventListener('change', handleImageUpload);
  removeImageBtn.addEventListener('click', handleRemoveImage);
});

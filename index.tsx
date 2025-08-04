import { GoogleGenAI, Type } from "@google/genai";

// --- DOM Elements ---
const symptomsInput = document.getElementById('symptoms-input') as HTMLTextAreaElement;
const analyzeButton = document.getElementById('analyze-button') as HTMLButtonElement;
const loadingIndicator = document.getElementById('loading-indicator') as HTMLDivElement;
const resultsSection = document.getElementById('results-section') as HTMLDivElement;
const disclaimerContainer = document.getElementById('disclaimer-container') as HTMLDivElement;
const conditionsContainer = document.getElementById('conditions-container') as HTMLDivElement;
const errorContainer = document.getElementById('error-container') as HTMLDivElement;
const buttonText = analyzeButton.querySelector('.button-text') as HTMLSpanElement;

// Image upload elements
const imageInput = document.getElementById('image-input') as HTMLInputElement;
const imageUploadContainer = document.getElementById('image-upload-container') as HTMLDivElement;
const imagePreviewContainer = document.getElementById('image-preview-container') as HTMLDivElement;
const imagePreview = document.getElementById('image-preview') as HTMLImageElement;
const removeImageBtn = document.getElementById('remove-image-btn') as HTMLButtonElement;


let ai: GoogleGenAI;
let uploadedImage: { mimeType: string; data: string; } | null = null;

/**
 * Initializes the GoogleGenAI client.
 */
function initializeAi() {
  try {
    ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  } catch (error) {
    console.error('Error initializing GoogleGenAI:', error);
    showError('Failed to initialize AI service. Please check your API key configuration.');
  }
}

/**
 * Sets the loading state of the UI.
 * @param {boolean} isLoading - Whether the app is in a loading state.
 */
function setLoading(isLoading: boolean) {
  if (isLoading) {
    analyzeButton.disabled = true;
    buttonText.textContent = 'Analyzing...';
    loadingIndicator.classList.remove('hidden');
    resultsSection.classList.add('hidden');
    errorContainer.classList.add('hidden');
  } else {
    analyzeButton.disabled = false;
    buttonText.textContent = 'Analyze Symptoms';
    loadingIndicator.classList.add('hidden');
  }
}

/**
 * Displays an error message in the UI.
 * @param {string} message - The error message to display.
 */
function showError(message: string) {
  errorContainer.textContent = message;
  errorContainer.classList.remove('hidden');
  resultsSection.classList.add('hidden');
}

/**
 * Renders the analysis results to the DOM.
 * @param {any} data - The parsed JSON data from the API response.
 */
function renderResults(data: any) {
    if (!data || !data.disclaimer || !data.conditions) {
        showError('The AI returned an unexpected response. Please try again.');
        console.error('Invalid data structure from API:', data);
        return;
    }

    // 1. Render Disclaimer
    disclaimerContainer.innerHTML = `<strong>Important Disclaimer:</strong> ${data.disclaimer}`;

    // 2. Render Conditions
    conditionsContainer.innerHTML = ''; // Clear previous results
    if (data.conditions.length > 0) {
        data.conditions.forEach((condition: any) => {
            const card = document.createElement('div');
            card.className = 'condition-card';
            card.innerHTML = `
                <h3>${condition.name || 'Unnamed Condition'}</h3>
                <p><strong class="label">Description:</strong> ${condition.description || 'No description available.'}</p>
                <p><strong class="label">Next Steps:</strong> ${condition.nextSteps || 'No suggested steps.'}</p>
            `;
            conditionsContainer.appendChild(card);
        });
    } else {
        conditionsContainer.innerHTML = '<p>No specific conditions could be identified based on the input. Please consult a healthcare professional for advice.</p>';
    }

    resultsSection.classList.remove('hidden');
}

/**
 * Handles the click event for the analyze button.
 */
async function handleAnalyzeClick() {
  if (!ai) {
    showError('AI service is not initialized.');
    return;
  }

  const prompt = symptomsInput.value.trim();
  if (!prompt) {
    showError('Please describe your symptoms before analyzing.');
    return;
  }

  setLoading(true);

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      disclaimer: {
        type: Type.STRING,
        description: "A strong but brief disclaimer stating this is not medical advice and the user must consult a doctor for diagnosis."
      },
      conditions: {
        type: Type.ARRAY,
        description: "A list of 1 to 4 potential medical conditions based on the symptoms and/or image.",
        items: {
          type: Type.OBJECT,
          properties: {
            name: {
              type: Type.STRING,
              description: "The name of the potential condition.",
            },
            description: {
              type: Type.STRING,
              description: "A brief, easy-to-understand description of the condition and why it might be relevant to the described symptoms and image.",
            },
            nextSteps: {
              type: Type.STRING,
              description: "Recommended next steps, for example: 'Consult a primary care physician', 'This may require emergency care, consider going to the nearest hospital', or 'Monitor symptoms and consult a doctor if they worsen'.",
            },
          },
          required: ["name", "description", "nextSteps"],
        },
      },
    },
    required: ["disclaimer", "conditions"],
  };

  try {
    const textPart = {
      text: `Analyze the following user-provided health symptoms and the attached image (if any) to generate potential related conditions. \n\nSymptoms: "${prompt}"`
    };

    const contents = uploadedImage
      ? { parts: [textPart, { inlineData: uploadedImage }] }
      : { parts: [textPart] };

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: contents,
      config: {
        systemInstruction: "You are an expert AI assistant providing informational insights into health conditions based on text and images. You are not a doctor. Your primary goal is to suggest possibilities based on symptoms and strongly urge the user to see a healthcare professional. You must not provide a definitive diagnosis. Your response must be in JSON format matching the provided schema.",
        responseMimeType: "application/json",
        responseSchema,
      },
    });

    const responseText = response.text.trim();
    const data = JSON.parse(responseText);
    renderResults(data);

  } catch (error) {
    console.error('API Call failed:', error);
    showError('An error occurred while analyzing the symptoms. Please try again later.');
  } finally {
    setLoading(false);
  }
}

/**
 * Handles the selection of an image file.
 * @param {Event} event - The change event from the file input.
 */
function handleImageUpload(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) {
        return;
    }

    if (!file.type.startsWith('image/')) {
        showError('Please select a valid image file.');
        return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
        const base64String = reader.result as string;
        const [header, data] = base64String.split(';base64,');
        const mimeType = header.split(':')[1];
        
        uploadedImage = { mimeType, data };
        
        imagePreview.src = base64String;
        imagePreviewContainer.classList.remove('hidden');
        imageUploadContainer.classList.add('hidden');
        errorContainer.classList.add('hidden');
    };
    reader.readAsDataURL(file);
}

/**
 * Handles the removal of the selected image.
 */
function handleRemoveImage() {
    uploadedImage = null;
    imageInput.value = ''; // Reset file input
    imagePreview.src = '#';
    imagePreviewContainer.classList.add('hidden');
    imageUploadContainer.classList.remove('hidden');
}

// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', () => {
    initializeAi();
    if (analyzeButton) {
        analyzeButton.addEventListener('click', handleAnalyzeClick);
    }
    if (imageInput) {
        imageInput.addEventListener('change', handleImageUpload);
    }
    if (removeImageBtn) {
        removeImageBtn.addEventListener('click', handleRemoveImage);
    }
});
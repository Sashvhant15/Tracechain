export type FoodClassification = "fresh" | "spoiled";

export type QualityGrade = "A" | "B" | "C" | "REJECT";

export type RecommendedAction =
  | "ALLOW_REGISTRATION"
  | "BLOCK_REGISTRATION"
  | "MANUAL_REVIEW";

export interface FoodQualityPrediction {
  filename: string;
  classification: FoodClassification;
  confidence: number;
  fresh_probability: number;
  spoiled_probability: number;
  quality_grade: QualityGrade;
  recommended_action: RecommendedAction;
  requires_manual_review: boolean;
  image_hash: string;
  model_version: string;
  prediction_threshold: number;
  predicted_at: string;
  prediction_hash: string;
  notice: string;
}

interface ApiErrorResponse {
  detail?: string;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const API_BASE_URL = (
  import.meta.env.VITE_AI_API_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export function validateFoodImage(file: File): void {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error(
      "Unsupported image type. Select a JPG, JPEG, PNG or WebP image.",
    );
  }

  if (file.size === 0) {
    throw new Error("The selected image is empty.");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("The selected image must be 5 MB or smaller.");
  }
}

export async function checkAiBackendHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/health`, {
      method: "GET",
    });

    if (!response.ok) {
      return false;
    }

    const data = (await response.json()) as {
      status?: string;
      model_loaded?: boolean;
    };

    return data.status === "healthy" && data.model_loaded === true;
  } catch {
    return false;
  }
}

export async function predictFoodQuality(
  file: File,
  signal?: AbortSignal,
): Promise<FoodQualityPrediction> {
  validateFoodImage(file);

  const formData = new FormData();

  // This name must match the FastAPI parameter:
  // file: UploadFile = File(...)
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/predict`, {
    method: "POST",
    body: formData,
    signal,
  });

  if (!response.ok) {
    let errorMessage = `Prediction failed with status ${response.status}.`;

    try {
      const errorResponse = (await response.json()) as ApiErrorResponse;

      if (errorResponse.detail) {
        errorMessage = errorResponse.detail;
      }
    } catch {
      // Keep the default error message when the response is not JSON.
    }

    throw new Error(errorMessage);
  }

  return (await response.json()) as FoodQualityPrediction;
}
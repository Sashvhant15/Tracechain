from __future__ import annotations

import hashlib
import io
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError
from tensorflow import keras


# =========================================================
# PROJECT PATHS
# =========================================================

APP_DIR = Path(__file__).resolve().parent
BASE_DIR = APP_DIR.parent

ARTIFACTS_DIR = BASE_DIR / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "food_quality_model.keras"
CLASS_NAMES_PATH = ARTIFACTS_DIR / "class_names.json"


# =========================================================
# MODEL CONFIGURATION
# =========================================================

IMAGE_WIDTH = 224
IMAGE_HEIGHT = 224
IMAGE_SIZE = (IMAGE_WIDTH, IMAGE_HEIGHT)

# The model returns the probability of the positive class:
# 0 = fresh
# 1 = spoiled
PREDICTION_THRESHOLD = 0.50

# Predictions close to 50% should be manually reviewed.
MANUAL_REVIEW_LOWER_BOUND = 0.40
MANUAL_REVIEW_UPPER_BOUND = 0.60

MODEL_VERSION = "1.0.0"

MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}

ALLOWED_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
}


# =========================================================
# CHECK MODEL FILE
# =========================================================

if not MODEL_PATH.exists():
    raise RuntimeError(
        "\nThe trained AI model was not found:\n"
        f"{MODEL_PATH}\n\n"
        "Run train_model.py before starting the API."
    )


# =========================================================
# LOAD CLASS INFORMATION
# =========================================================

class_names = ["fresh", "spoiled"]

if CLASS_NAMES_PATH.exists():
    try:
        with CLASS_NAMES_PATH.open(
            mode="r",
            encoding="utf-8",
        ) as file:
            class_data = json.load(file)

        loaded_class_names = class_data.get("class_names")

        if loaded_class_names == ["fresh", "spoiled"]:
            class_names = loaded_class_names

    except (OSError, json.JSONDecodeError, TypeError):
        print(
            "Warning: class_names.json could not be read. "
            "Using default classes: fresh and spoiled."
        )


# =========================================================
# LOAD TRAINED MODEL
# =========================================================

print("\n========================================")
print("TraceChain AI Prediction API")
print("========================================")
print(f"Loading model from: {MODEL_PATH}")

try:
    model = keras.models.load_model(
        MODEL_PATH,
        compile=False,
    )
except Exception as error:
    raise RuntimeError(
        f"Unable to load the trained model: {error}"
    ) from error

print("Model loaded successfully.")
print(f"Classes: {class_names}")
print("========================================\n")


# =========================================================
# CREATE FASTAPI APPLICATION
# =========================================================

app = FastAPI(
    title="TraceChain AI Food-Quality API",
    description=(
        "Analyses a food image and predicts whether it is "
        "fresh or spoiled."
    ),
    version=MODEL_VERSION,
)


# =========================================================
# CORS CONFIGURATION
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8080",
        "http://127.0.0.1:8080",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# =========================================================
# HELPER FUNCTIONS
# =========================================================

def create_sha256_hash(data: bytes) -> str:
    """Create a SHA-256 hash from binary data."""

    return hashlib.sha256(data).hexdigest()


def create_prediction_hash(
    prediction_data: dict[str, Any],
) -> str:
    """
    Create a deterministic SHA-256 hash from the
    prediction response.
    """

    canonical_json = json.dumps(
        prediction_data,
        sort_keys=True,
        separators=(",", ":"),
    )

    return hashlib.sha256(
        canonical_json.encode("utf-8")
    ).hexdigest()


def determine_quality_grade(
    fresh_probability: float,
) -> str:
    """
    Application-level quality grade.

    This is based on the model's fresh probability and
    is not a laboratory-certified food-safety grade.
    """

    if fresh_probability >= 0.90:
        return "A"

    if fresh_probability >= 0.75:
        return "B"

    if fresh_probability >= 0.60:
        return "C"

    return "REJECT"


def determine_recommended_action(
    spoiled_probability: float,
) -> str:
    """Return an application recommendation."""

    if (
        MANUAL_REVIEW_LOWER_BOUND
        <= spoiled_probability
        <= MANUAL_REVIEW_UPPER_BOUND
    ):
        return "MANUAL_REVIEW"

    if spoiled_probability >= PREDICTION_THRESHOLD:
        return "BLOCK_REGISTRATION"

    return "ALLOW_REGISTRATION"


def load_and_prepare_image(
    image_bytes: bytes,
) -> np.ndarray:
    """
    Validate, resize and convert an uploaded image
    into the input format expected by the model.
    """

    try:
        with Image.open(io.BytesIO(image_bytes)) as uploaded_image:
            width, height = uploaded_image.size

            if width * height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail=(
                        "Image dimensions are too large. "
                        "Use an image smaller than 25 megapixels."
                    ),
                )

            # Correct images taken with rotated phone cameras.
            image = ImageOps.exif_transpose(uploaded_image)

            # Convert grayscale, RGBA or palette images to RGB.
            image = image.convert("RGB")

            # Resize to the same dimensions used during training.
            image = image.resize(
                IMAGE_SIZE,
                Image.Resampling.LANCZOS,
            )

    except HTTPException:
        raise

    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
    ) as error:
        raise HTTPException(
            status_code=400,
            detail=(
                "The uploaded file could not be read as "
                "a valid image."
            ),
        ) from error

    image_array = np.asarray(
        image,
        dtype=np.float32,
    )

    # Add the batch dimension:
    # (224, 224, 3) becomes (1, 224, 224, 3)
    image_array = np.expand_dims(
        image_array,
        axis=0,
    )

    return image_array


# =========================================================
# ROOT ENDPOINT
# =========================================================

@app.get("/")
def root() -> dict[str, Any]:
    return {
        "application": "TraceChain AI Food-Quality API",
        "status": "running",
        "model_version": MODEL_VERSION,
        "supported_classes": class_names,
        "documentation": "/docs",
    }


# =========================================================
# HEALTH-CHECK ENDPOINT
# =========================================================

@app.get("/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "healthy",
        "model_loaded": model is not None,
        "model_file": MODEL_PATH.name,
        "model_version": MODEL_VERSION,
        "classes": class_names,
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),
    }


# =========================================================
# PREDICTION ENDPOINT
# =========================================================

@app.post("/predict")
async def predict_food_quality(
    file: UploadFile = File(...),
) -> dict[str, Any]:
    """
    Analyse one uploaded food image.

    The current model was trained for fresh-versus-spoiled
    classification using the selected food dataset.
    """

    filename = file.filename or "uploaded-image"

    file_extension = Path(filename).suffix.lower()

    if file_extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=(
                "Unsupported file extension. "
                "Upload a JPG, JPEG, PNG or WebP image."
            ),
        )

    if (
        file.content_type
        and file.content_type not in ALLOWED_CONTENT_TYPES
    ):
        raise HTTPException(
            status_code=415,
            detail=(
                "Unsupported content type. "
                "Upload a JPG, JPEG, PNG or WebP image."
            ),
        )

    image_bytes = await file.read()

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="The uploaded image is empty.",
        )

    if len(image_bytes) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                "The image is too large. "
                "The maximum permitted size is 5 MB."
            ),
        )

    image_hash = create_sha256_hash(image_bytes)

    image_array = load_and_prepare_image(
        image_bytes
    )

    try:
        raw_prediction = model.predict(
            image_array,
            verbose=0,
        )
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=(
                "The AI model could not analyse the image."
            ),
        ) from error

    spoiled_probability = float(
        raw_prediction[0][0]
    )

    # Protect against tiny numerical values outside 0–1.
    spoiled_probability = max(
        0.0,
        min(1.0, spoiled_probability),
    )

    fresh_probability = (
        1.0 - spoiled_probability
    )

    if spoiled_probability >= PREDICTION_THRESHOLD:
        predicted_class = "spoiled"
        confidence = spoiled_probability
    else:
        predicted_class = "fresh"
        confidence = fresh_probability

    quality_grade = determine_quality_grade(
        fresh_probability
    )

    recommended_action = determine_recommended_action(
        spoiled_probability
    )

    requires_manual_review = (
        recommended_action == "MANUAL_REVIEW"
    )

    prediction_time = datetime.now(
        timezone.utc
    ).isoformat()

    prediction_without_hash = {
        "filename": filename,
        "classification": predicted_class,
        "confidence": round(confidence, 6),
        "fresh_probability": round(
            fresh_probability,
            6,
        ),
        "spoiled_probability": round(
            spoiled_probability,
            6,
        ),
        "quality_grade": quality_grade,
        "recommended_action": recommended_action,
        "requires_manual_review": requires_manual_review,
        "image_hash": image_hash,
        "model_version": MODEL_VERSION,
        "prediction_threshold": PREDICTION_THRESHOLD,
        "predicted_at": prediction_time,
    }

    prediction_hash = create_prediction_hash(
        prediction_without_hash
    )

    return {
        **prediction_without_hash,
        "prediction_hash": prediction_hash,
        "notice": (
            "This result is an AI-assisted estimate and "
            "must not be treated as a certified food-safety "
            "inspection."
        ),
    }
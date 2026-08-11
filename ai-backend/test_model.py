from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from sklearn.metrics import classification_report, confusion_matrix
from tensorflow import keras


# =========================================================
# PROJECT PATHS
# =========================================================

BASE_DIR = Path(__file__).resolve().parent

TEST_DIR = BASE_DIR / "datasets" / "test"
ARTIFACTS_DIR = BASE_DIR / "artifacts"

MODEL_PATH = ARTIFACTS_DIR / "food_quality_model.keras"
TEST_RESULTS_PATH = ARTIFACTS_DIR / "test_results.json"


# =========================================================
# TEST CONFIGURATION
# =========================================================

IMAGE_HEIGHT = 224
IMAGE_WIDTH = 224
IMAGE_SIZE = (IMAGE_HEIGHT, IMAGE_WIDTH)

BATCH_SIZE = 16

# Output below 0.5 = fresh
# Output 0.5 or above = spoiled
PREDICTION_THRESHOLD = 0.50

SUPPORTED_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".bmp",
    ".gif",
}


# =========================================================
# VERIFY MODEL AND TEST FOLDERS
# =========================================================

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        "\nTrained model was not found:\n"
        f"{MODEL_PATH}\n\n"
        "Run train_model.py before testing."
    )

if not TEST_DIR.exists():
    raise FileNotFoundError(
        "\nTest dataset folder was not found:\n"
        f"{TEST_DIR}\n\n"
        "Expected folders:\n"
        "datasets\\test\\fresh\n"
        "datasets\\test\\spoiled"
    )

fresh_test_directory = TEST_DIR / "fresh"
spoiled_test_directory = TEST_DIR / "spoiled"

if not fresh_test_directory.exists():
    raise FileNotFoundError(
        "\nFresh test folder was not found:\n"
        f"{fresh_test_directory}"
    )

if not spoiled_test_directory.exists():
    raise FileNotFoundError(
        "\nSpoiled test folder was not found:\n"
        f"{spoiled_test_directory}"
    )


# =========================================================
# COUNT TEST IMAGES
# =========================================================

fresh_test_images = [
    file
    for file in fresh_test_directory.iterdir()
    if file.is_file()
    and file.suffix.lower() in SUPPORTED_EXTENSIONS
]

spoiled_test_images = [
    file
    for file in spoiled_test_directory.iterdir()
    if file.is_file()
    and file.suffix.lower() in SUPPORTED_EXTENSIONS
]

total_test_images = (
    len(fresh_test_images)
    + len(spoiled_test_images)
)

print("\n========================================")
print("TraceChain AI Model Testing")
print("========================================")
print(f"Fresh test images:   {len(fresh_test_images)}")
print(f"Spoiled test images: {len(spoiled_test_images)}")
print(f"Total test images:   {total_test_images}")
print("========================================\n")

if len(fresh_test_images) == 0:
    raise ValueError(
        "\nNo supported images were found in:\n"
        f"{fresh_test_directory}"
    )

if len(spoiled_test_images) == 0:
    raise ValueError(
        "\nNo supported images were found in:\n"
        f"{spoiled_test_directory}"
    )

if len(fresh_test_images) < 10 or len(spoiled_test_images) < 10:
    print(
        "Warning: The test set is very small.\n"
        "Use at least 10–20 separate images per class "
        "for a more meaningful test.\n"
    )


# =========================================================
# LOAD TEST DATASET
# =========================================================

test_dataset = keras.utils.image_dataset_from_directory(
    TEST_DIR,
    image_size=IMAGE_SIZE,
    batch_size=BATCH_SIZE,
    label_mode="binary",
    shuffle=False,
)

class_names = test_dataset.class_names

print(f"Detected test classes: {class_names}")

expected_classes = ["fresh", "spoiled"]

if class_names != expected_classes:
    raise ValueError(
        "\nIncorrect test-folder names.\n\n"
        f"Expected: {expected_classes}\n"
        f"Detected: {class_names}\n\n"
        "Folders must be named exactly:\n"
        "datasets\\test\\fresh\n"
        "datasets\\test\\spoiled"
    )


# =========================================================
# LOAD TRAINED MODEL
# =========================================================

print("\nLoading trained model...")

model = keras.models.load_model(MODEL_PATH)

print("Model loaded successfully.")


# =========================================================
# EVALUATE MODEL
# =========================================================

print("\n========================================")
print("Evaluating model")
print("========================================\n")

evaluation_results = model.evaluate(
    test_dataset,
    verbose=1,
    return_dict=True,
)


# =========================================================
# GENERATE PREDICTIONS
# =========================================================

print("\nGenerating predictions...\n")

spoiled_probabilities = model.predict(
    test_dataset,
    verbose=1,
).reshape(-1)

predicted_labels = (
    spoiled_probabilities >= PREDICTION_THRESHOLD
).astype(int)

true_labels = np.concatenate(
    [
        labels.numpy().reshape(-1)
        for _, labels in test_dataset
    ]
).astype(int)


# =========================================================
# VERIFY RESULT LENGTHS
# =========================================================

if len(true_labels) != len(predicted_labels):
    raise RuntimeError(
        "The number of true labels does not match "
        "the number of predictions."
    )


# =========================================================
# CONFUSION MATRIX
# =========================================================

matrix = confusion_matrix(
    true_labels,
    predicted_labels,
    labels=[0, 1],
)

true_fresh = int(matrix[0][0])
fresh_predicted_spoiled = int(matrix[0][1])
spoiled_predicted_fresh = int(matrix[1][0])
true_spoiled = int(matrix[1][1])


# =========================================================
# CLASSIFICATION REPORT
# =========================================================

report_text = classification_report(
    true_labels,
    predicted_labels,
    target_names=class_names,
    digits=4,
    zero_division=0,
)

report_dictionary = classification_report(
    true_labels,
    predicted_labels,
    target_names=class_names,
    output_dict=True,
    zero_division=0,
)


# =========================================================
# DISPLAY EVALUATION METRICS
# =========================================================

print("\n========================================")
print("MODEL TEST RESULTS")
print("========================================")

for metric_name, metric_value in evaluation_results.items():
    print(
        f"{metric_name.replace('_', ' ').title():<20}: "
        f"{float(metric_value):.4f}"
    )


# =========================================================
# DISPLAY CONFUSION MATRIX
# =========================================================

print("\nConfusion matrix:")
print()
print("                       Predicted")
print("                  Fresh     Spoiled")
print(
    f"Actual Fresh      {true_fresh:<9} "
    f"{fresh_predicted_spoiled}"
)
print(
    f"Actual Spoiled    {spoiled_predicted_fresh:<9} "
    f"{true_spoiled}"
)

print("\nConfusion matrix meaning:")
print(f"Correctly detected fresh:       {true_fresh}")
print(
    "Fresh incorrectly marked spoiled: "
    f"{fresh_predicted_spoiled}"
)
print(
    "Spoiled incorrectly marked fresh: "
    f"{spoiled_predicted_fresh}"
)
print(f"Correctly detected spoiled:     {true_spoiled}")


# =========================================================
# DISPLAY CLASSIFICATION REPORT
# =========================================================

print("\nClassification report:\n")
print(report_text)


# =========================================================
# CALCULATE MANUAL SUMMARY
# =========================================================

correct_predictions = int(
    np.sum(true_labels == predicted_labels)
)

incorrect_predictions = int(
    np.sum(true_labels != predicted_labels)
)

test_accuracy = (
    correct_predictions / len(true_labels)
    if len(true_labels) > 0
    else 0.0
)

spoiled_recall = (
    true_spoiled
    / (true_spoiled + spoiled_predicted_fresh)
    if (true_spoiled + spoiled_predicted_fresh) > 0
    else 0.0
)


# =========================================================
# SAVE TEST RESULTS
# =========================================================

test_results = {
    "model_path": str(MODEL_PATH),
    "test_directory": str(TEST_DIR),
    "prediction_threshold": PREDICTION_THRESHOLD,
    "total_test_images": int(len(true_labels)),
    "fresh_test_images": len(fresh_test_images),
    "spoiled_test_images": len(spoiled_test_images),
    "correct_predictions": correct_predictions,
    "incorrect_predictions": incorrect_predictions,
    "test_accuracy": float(test_accuracy),
    "spoiled_recall": float(spoiled_recall),
    "evaluation": {
        name: float(value)
        for name, value in evaluation_results.items()
    },
    "confusion_matrix": matrix.tolist(),
    "classification_report": report_dictionary,
}

with TEST_RESULTS_PATH.open(
    mode="w",
    encoding="utf-8",
) as file:
    json.dump(
        test_results,
        file,
        indent=2,
    )


# =========================================================
# FINAL SUMMARY
# =========================================================

print("\n========================================")
print("FINAL TEST SUMMARY")
print("========================================")
print(f"Total test images:       {len(true_labels)}")
print(f"Correct predictions:     {correct_predictions}")
print(f"Incorrect predictions:   {incorrect_predictions}")
print(f"Overall test accuracy:   {test_accuracy * 100:.2f}%")
print(f"Spoiled-food recall:     {spoiled_recall * 100:.2f}%")
print(f"Results saved at:        {TEST_RESULTS_PATH}")
print("========================================")

if spoiled_predicted_fresh > 0:
    print(
        "\nImportant warning: "
        f"{spoiled_predicted_fresh} spoiled image(s) "
        "were incorrectly classified as fresh."
    )

if test_accuracy < 0.70:
    print(
        "\nWarning: Test accuracy is below 70%. "
        "The model may need more images, improved labels, "
        "or additional training."
    )
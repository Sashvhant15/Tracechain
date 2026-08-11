from __future__ import annotations

import json
from pathlib import Path

import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers


# =========================================================
# PROJECT PATHS
# =========================================================

BASE_DIR = Path(__file__).resolve().parent

# Correct folder name: datasets
TRAIN_DIR = BASE_DIR / "datasets" / "train"

ARTIFACTS_DIR = BASE_DIR / "artifacts"
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

MODEL_PATH = ARTIFACTS_DIR / "food_quality_model.keras"
CLASS_NAMES_PATH = ARTIFACTS_DIR / "class_names.json"
TRAINING_HISTORY_PATH = ARTIFACTS_DIR / "training_history.json"


# =========================================================
# TRAINING CONFIGURATION
# =========================================================

IMAGE_HEIGHT = 224
IMAGE_WIDTH = 224
IMAGE_SIZE = (IMAGE_HEIGHT, IMAGE_WIDTH)

BATCH_SIZE = 16
EPOCHS = 15
VALIDATION_SPLIT = 0.20
RANDOM_SEED = 42


# =========================================================
# CHECK DATASET FOLDERS
# =========================================================

fresh_directory = TRAIN_DIR / "fresh"
spoiled_directory = TRAIN_DIR / "spoiled"

if not TRAIN_DIR.exists():
    raise FileNotFoundError(
        f"\nTraining dataset folder was not found:\n"
        f"{TRAIN_DIR}\n\n"
        "Expected structure:\n"
        "datasets\\train\\fresh\n"
        "datasets\\train\\spoiled\n"
    )

if not fresh_directory.exists():
    raise FileNotFoundError(
        f"\nFresh-image folder was not found:\n"
        f"{fresh_directory}\n"
    )

if not spoiled_directory.exists():
    raise FileNotFoundError(
        f"\nSpoiled-image folder was not found:\n"
        f"{spoiled_directory}\n"
    )


# =========================================================
# COUNT IMAGES
# =========================================================

SUPPORTED_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".bmp",
    ".gif",
}

fresh_images = [
    file
    for file in fresh_directory.iterdir()
    if file.is_file()
    and file.suffix.lower() in SUPPORTED_EXTENSIONS
]

spoiled_images = [
    file
    for file in spoiled_directory.iterdir()
    if file.is_file()
    and file.suffix.lower() in SUPPORTED_EXTENSIONS
]

print("\n========================================")
print("TraceChain AI Food-Quality Training")
print("========================================")
print(f"Fresh images:   {len(fresh_images)}")
print(f"Spoiled images: {len(spoiled_images)}")
print(f"Total images:   {len(fresh_images) + len(spoiled_images)}")
print("========================================\n")

if len(fresh_images) == 0:
    raise ValueError(
        f"No supported images were found in:\n{fresh_directory}"
    )

if len(spoiled_images) == 0:
    raise ValueError(
        f"No supported images were found in:\n{spoiled_directory}"
    )

if len(fresh_images) < 10 or len(spoiled_images) < 10:
    print(
        "Warning: Each class should contain at least 10 images.\n"
        "For better results, use 100 or more images per class.\n"
    )


# =========================================================
# LOAD TRAINING DATASET
# =========================================================

train_dataset = keras.utils.image_dataset_from_directory(
    TRAIN_DIR,
    validation_split=VALIDATION_SPLIT,
    subset="training",
    seed=RANDOM_SEED,
    image_size=IMAGE_SIZE,
    batch_size=BATCH_SIZE,
    label_mode="binary",
    shuffle=True,
)


# =========================================================
# LOAD VALIDATION DATASET
# =========================================================

validation_dataset = keras.utils.image_dataset_from_directory(
    TRAIN_DIR,
    validation_split=VALIDATION_SPLIT,
    subset="validation",
    seed=RANDOM_SEED,
    image_size=IMAGE_SIZE,
    batch_size=BATCH_SIZE,
    label_mode="binary",
    shuffle=True,
)


# =========================================================
# VERIFY CLASS LABELS
# =========================================================

class_names = train_dataset.class_names

print(f"\nDetected classes: {class_names}")

expected_classes = ["fresh", "spoiled"]

if class_names != expected_classes:
    raise ValueError(
        "\nIncorrect training-folder names.\n\n"
        f"Expected: {expected_classes}\n"
        f"Detected: {class_names}\n\n"
        "The folders must be named exactly:\n"
        "datasets\\train\\fresh\n"
        "datasets\\train\\spoiled\n"
    )

# Keras uses alphabetical class order:
# 0 = fresh
# 1 = spoiled

class_mapping = {
    "0": "fresh",
    "1": "spoiled",
}

with CLASS_NAMES_PATH.open(
    mode="w",
    encoding="utf-8",
) as file:
    json.dump(
        {
            "class_names": class_names,
            "class_mapping": class_mapping,
        },
        file,
        indent=2,
    )


# =========================================================
# OPTIMISE DATA PIPELINE
# =========================================================

AUTOTUNE = tf.data.AUTOTUNE

train_dataset = train_dataset.prefetch(
    buffer_size=AUTOTUNE,
)

validation_dataset = validation_dataset.prefetch(
    buffer_size=AUTOTUNE,
)


# =========================================================
# DATA AUGMENTATION
# =========================================================

data_augmentation = keras.Sequential(
    [
        layers.RandomFlip(
            mode="horizontal",
        ),
        layers.RandomRotation(
            factor=0.10,
        ),
        layers.RandomZoom(
            height_factor=0.10,
            width_factor=0.10,
        ),
        layers.RandomContrast(
            factor=0.10,
        ),
    ],
    name="data_augmentation",
)


# =========================================================
# LOAD PRETRAINED MOBILENETV2
# =========================================================

print("\nLoading MobileNetV2 pretrained model...")

base_model = keras.applications.MobileNetV2(
    input_shape=(
        IMAGE_HEIGHT,
        IMAGE_WIDTH,
        3,
    ),
    include_top=False,
    weights="imagenet",
)

# Freeze the pretrained model during initial training.
base_model.trainable = False


# =========================================================
# BUILD CLASSIFICATION MODEL
# =========================================================

inputs = keras.Input(
    shape=(
        IMAGE_HEIGHT,
        IMAGE_WIDTH,
        3,
    ),
    name="food_image",
)

# Apply image augmentation during training.
x = data_augmentation(inputs)

# Apply MobileNetV2 preprocessing.
x = keras.applications.mobilenet_v2.preprocess_input(x)

# Extract image features.
x = base_model(
    x,
    training=False,
)

# Convert feature maps into one feature vector.
x = layers.GlobalAveragePooling2D(
    name="global_average_pooling",
)(x)

# Reduce overfitting.
x = layers.Dropout(
    rate=0.30,
    name="dropout",
)(x)

# Binary output:
# Value near 0 = fresh
# Value near 1 = spoiled
outputs = layers.Dense(
    units=1,
    activation="sigmoid",
    name="spoiled_probability",
)(x)

model = keras.Model(
    inputs=inputs,
    outputs=outputs,
    name="tracechain_food_quality_model",
)


# =========================================================
# COMPILE MODEL
# =========================================================

model.compile(
    optimizer=keras.optimizers.Adam(
        learning_rate=0.001,
    ),
    loss="binary_crossentropy",
    metrics=[
        keras.metrics.BinaryAccuracy(
            name="accuracy",
        ),
        keras.metrics.Precision(
            name="precision",
        ),
        keras.metrics.Recall(
            name="recall",
        ),
    ],
)

print("\nModel summary:\n")
model.summary()


# =========================================================
# CALLBACKS
# =========================================================

callbacks = [
    keras.callbacks.ModelCheckpoint(
        filepath=MODEL_PATH,
        monitor="val_loss",
        save_best_only=True,
        verbose=1,
    ),
    keras.callbacks.EarlyStopping(
        monitor="val_loss",
        patience=4,
        restore_best_weights=True,
        verbose=1,
    ),
    keras.callbacks.ReduceLROnPlateau(
        monitor="val_loss",
        factor=0.20,
        patience=2,
        min_lr=0.000001,
        verbose=1,
    ),
]


# =========================================================
# TRAIN MODEL
# =========================================================

print("\n========================================")
print("Starting model training")
print("========================================\n")

history = model.fit(
    train_dataset,
    validation_data=validation_dataset,
    epochs=EPOCHS,
    callbacks=callbacks,
)


# =========================================================
# SAVE FINAL MODEL
# =========================================================

model.save(MODEL_PATH)


# =========================================================
# SAVE TRAINING HISTORY
# =========================================================

training_history = {
    metric_name: [
        float(value)
        for value in metric_values
    ]
    for metric_name, metric_values
    in history.history.items()
}

with TRAINING_HISTORY_PATH.open(
    mode="w",
    encoding="utf-8",
) as file:
    json.dump(
        training_history,
        file,
        indent=2,
    )


# =========================================================
# SHOW FINAL RESULTS
# =========================================================

best_validation_accuracy = max(
    history.history.get(
        "val_accuracy",
        [0.0],
    )
)

best_validation_loss = min(
    history.history.get(
        "val_loss",
        [0.0],
    )
)

print("\n========================================")
print("Training completed successfully")
print("========================================")
print(f"Best validation accuracy: {best_validation_accuracy:.4f}")
print(f"Best validation loss:     {best_validation_loss:.4f}")
print(f"Model saved at:           {MODEL_PATH}")
print(f"Classes saved at:         {CLASS_NAMES_PATH}")
print(f"History saved at:         {TRAINING_HISTORY_PATH}")
print("========================================")
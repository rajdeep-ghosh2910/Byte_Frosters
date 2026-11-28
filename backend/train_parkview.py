
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from PIL import Image
from pathlib import Path
import random

# Paths
BASE_DIR = Path(__file__).parent / "training_data"
MODEL_PATH = Path(__file__).parent / "parkview_classifier.pth"

# Settings
IMAGE_SIZE = 128
BATCH_SIZE = 16
EPOCHS = 15
LEARNING_RATE = 0.001

random.seed(42)
torch.manual_seed(42)

# FREE = 0, BUSY = 1
class ParkingDataset(Dataset):
    def __init__(self, files):
        self.files = files

    def __len__(self):
        return len(self.files)

    def __getitem__(self, index):
        path, label = self.files[index]

        image = Image.open(path).convert("RGB")
        image = image.resize((IMAGE_SIZE, IMAGE_SIZE))

        # Convert image to tensor and scale pixels to 0–1
        image = torch.tensor(
            list(image.getdata()), dtype=torch.float32
        ).reshape(IMAGE_SIZE, IMAGE_SIZE, 3).permute(2, 0, 1) / 255.0

        return image, torch.tensor(label, dtype=torch.long)


# Collect images and labels
all_files = []

for path in (BASE_DIR / "free").glob("*.jpg"):
    all_files.append((path, 0))

for path in (BASE_DIR / "busy").glob("*.jpg"):
    all_files.append((path, 1))

# Split by frame number, not randomly by image.
# Frames 000–075 for training; 080–115 for validation.
train_files = []
val_files = []

for item in all_files:
    filename = item[0].stem
    frame_time = int(filename.split("_")[1])

    if frame_time <= 75:
        train_files.append(item)
    elif frame_time <= 115:
        val_files.append(item)

print("Training images:", len(train_files))
print("Validation images:", len(val_files))

if not train_files or not val_files:
    raise ValueError("Training or validation set is empty. Check filenames.")

train_dataset = ParkingDataset(train_files)
val_dataset = ParkingDataset(val_files)

train_loader = DataLoader(
    train_dataset, batch_size=BATCH_SIZE, shuffle=True
)

val_loader = DataLoader(
    val_dataset, batch_size=BATCH_SIZE, shuffle=False
)


# CNN architecture
class ParkingCNN(nn.Module):
    def __init__(self):
        super().__init__()

        self.features = nn.Sequential(
            nn.Conv2d(3, 16, 3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),

            nn.Conv2d(16, 32, 3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),

            nn.Conv2d(32, 64, 3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),

            nn.AdaptiveAvgPool2d((1, 1))
        )

        self.classifier = nn.Linear(64, 2)

    def forward(self, x):
        x = self.features(x)
        x = x.view(x.size(0), -1)
        return self.classifier(x)


model = ParkingCNN()

# Handle the difference in class counts
free_count = sum(1 for _, label in train_files if label == 0)
busy_count = sum(1 for _, label in train_files if label == 1)

class_weights = torch.tensor([
    len(train_files) / (2 * free_count),
    len(train_files) / (2 * busy_count)
], dtype=torch.float32)

criterion = nn.CrossEntropyLoss(weight=class_weights)
optimizer = torch.optim.Adam(model.parameters(), lr=LEARNING_RATE)


# Training
for epoch in range(EPOCHS):
    model.train()
    total_loss = 0

    for images, labels in train_loader:
        optimizer.zero_grad()

        outputs = model(images)
        loss = criterion(outputs, labels)

        loss.backward()
        optimizer.step()

        total_loss += loss.item()

    # Validation
    model.eval()
    correct = 0
    total = 0

    with torch.no_grad():
        for images, labels in val_loader:
            outputs = model(images)
            predictions = torch.argmax(outputs, dim=1)

            correct += (predictions == labels).sum().item()
            total += labels.size(0)

    accuracy = 100 * correct / total

    print(
        f"Epoch {epoch + 1}/{EPOCHS} | "
        f"Loss: {total_loss / len(train_loader):.4f} | "
        f"Validation accuracy: {accuracy:.2f}%"
    )


# Save separately; don't overwrite the old model
torch.save(model.state_dict(), MODEL_PATH)

print("\nNew model saved at:", MODEL_PATH)

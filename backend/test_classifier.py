
import torch
import torch.nn as nn
from torchvision import transforms
from PIL import Image
import sys

# Same model architecture used during training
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
        x = x.flatten(1)
        return self.classifier(x)


# Load model
model = ParkingCNN()
model.load_state_dict(
    torch.load("parking_classifier.pth", map_location="cpu")
)
model.eval()

# Image preprocessing
transform = transforms.Compose([
    transforms.Resize((128, 128)),
    transforms.ToTensor()
])

# Get image path from command line
if len(sys.argv) < 2:
    print("Usage: python test_classifier.py <image_path>")
    sys.exit()

image_path = sys.argv[1]

# Predict
image = Image.open(image_path).convert("RGB")
image = transform(image).unsqueeze(0)

with torch.no_grad():
    output = model(image)
    probabilities = torch.softmax(output, dim=1)
    prediction = output.argmax(dim=1).item()

labels = ["FREE", "BUSY"]

print("\nPrediction:", labels[prediction])
print("Confidence:", f"{probabilities[0][prediction].item() * 100:.2f}%")

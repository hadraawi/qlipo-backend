#!/bin/bash
# This runs during Render build phase
echo "Installing dependencies..."
npm install

echo "Installing ffmpeg..."
apt-get update -y
apt-get install -y ffmpeg

echo "Installing yt-dlp..."
pip3 install -U yt-dlp

echo "Build complete ✓"

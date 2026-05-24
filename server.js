const express = require("express");
const cors = require("cors");
const { exec } = require("child_process");
const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(cors());
app.use(express.json());

// Temp folder to store clips
const TMP = path.join(__dirname, "tmp");
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP);

// Clean up files older than 10 minutes
setInterval(() => {
  const now = Date.now();
  fs.readdirSync(TMP).forEach((file) => {
    const filePath = path.join(TMP, file);
    const stat = fs.statSync(filePath);
    if (now - stat.mtimeMs > 10 * 60 * 1000) {
      fs.unlinkSync(filePath);
    }
  });
}, 5 * 60 * 1000);

// POST /clip
// Body: { url, start, duration }
// start = "00:01:30" (HH:MM:SS) or seconds like "90"
// duration = 30 or 60
app.post("/clip", async (req, res) => {
  const { url, start, duration } = req.body;

  // Basic validation
  if (!url || !start || !duration) {
    return res.status(400).json({ error: "url, start, and duration are required." });
  }
  if (![30, 60].includes(Number(duration))) {
    return res.status(400).json({ error: "duration must be 30 or 60 seconds." });
  }
  if (!url.includes("youtube.com") && !url.includes("youtu.be")) {
    return res.status(400).json({ error: "Only YouTube URLs are supported." });
  }

  const clipId = uuidv4();
  const outputFile = path.join(TMP, `${clipId}.mp4`);

  // yt-dlp downloads the video, ffmpeg cuts the clip
  // -ss before -i = fast seek (keyframe), -t = duration
  const command = [
    `yt-dlp`,
    `-f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best"`,
    `--merge-output-format mp4`,
    `-o -`,                         // stream to stdout
    `"${url}"`,
    `|`,
    `ffmpeg`,
    `-ss ${start}`,                 // seek to start time
    `-i pipe:0`,                    // read from stdin
    `-t ${duration}`,               // clip duration
    `-c:v libx264 -c:a aac`,        // re-encode for clean cut
    `-movflags +faststart`,         // web-optimized MP4
    `-y "${outputFile}"`,           // output file
  ].join(" ");

  console.log(`[clip] Starting: ${url} | start=${start} | duration=${duration}s`);

  exec(command, { timeout: 120000 }, (err, stdout, stderr) => {
    if (err) {
      console.error("[clip] Error:", err.message);
      return res.status(500).json({ error: "Failed to process clip. Check the URL and try again." });
    }

    if (!fs.existsSync(outputFile)) {
      return res.status(500).json({ error: "Clip file was not created." });
    }

    console.log(`[clip] Done: ${outputFile}`);

    // Send the file as a download
    res.download(outputFile, `qlipo-clip-${clipId}.mp4`, (downloadErr) => {
      if (downloadErr) {
        console.error("[clip] Download error:", downloadErr.message);
      }
      // Delete file after sending
      fs.unlink(outputFile, () => {});
    });
  });
});

// Health check
app.get("/", (req, res) => {
  res.json({ status: "Qlipo API running ✓" });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Qlipo backend running on port ${PORT}`);
});

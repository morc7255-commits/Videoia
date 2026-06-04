const express = require("express");
const fetch = require("node-fetch");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

const PEXELS_KEY = "YGaxVsgmtYWNvhnHJszmmBmbyoMkc84HMohFQis8N7g3AN0XaSqVCOcr";
const ELEVEN_KEY = "sk_cb15faf8bb87493ec7a92ff0fda21b7482274aad4ef0f9a1";
const ELEVEN_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // Rachel - voix française naturelle

// 1. Générer le script avec Claude
app.post("/api/generate-script", async (req, res) => {
  const { topic, style, duration, language } = req.body;
  const wordCount = parseInt(duration) * 130;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_KEY || "",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2000,
        messages: [{
          role: "user",
          content: `Tu es un scénariste professionnel. Crée un script de vidéo ${style} en ${language} sur: "${topic}". 
          Le script doit faire ${wordCount} mots pour ${duration} minute(s).
          Style: engageant, naturel, avec une intro accrocheuse et une conclusion forte.
          Réponds UNIQUEMENT avec le script, sans titre ni commentaire.`
        }]
      })
    });
    const data = await response.json();
    res.json({ script: data.content?.[0]?.text || "" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 2. Chercher vidéos Pexels
app.post("/api/search-videos", async (req, res) => {
  const { keywords } = req.body;
  try {
    const response = await fetch(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(keywords)}&per_page=10&size=medium`,
      { headers: { Authorization: PEXELS_KEY } }
    );
    const data = await response.json();
    const videos = data.videos?.map(v => ({
      url: v.video_files?.find(f => f.quality === "hd")?.link || v.video_files?.[0]?.link,
      thumbnail: v.image,
      duration: v.duration,
    })) || [];
    res.json({ videos });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 3. Générer voix off avec ElevenLabs
app.post("/api/generate-voice", async (req, res) => {
  const { text } = req.body;
  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_VOICE_ID}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": ELEVEN_KEY,
        },
        body: JSON.stringify({
          text: text,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.5, similarity_boost: 0.8 }
        })
      }
    );
    const audioBuffer = await response.buffer();
    const fileName = `voice_${Date.now()}.mp3`;
    const filePath = path.join("/tmp", fileName);
    fs.writeFileSync(filePath, audioBuffer);
    res.json({ audioUrl: `/audio/${fileName}` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Servir les fichiers audio
app.get("/audio/:filename", (req, res) => {
  const filePath = path.join("/tmp", req.params.filename);
  if (fs.existsSync(filePath)) {
    res.sendFile(filePath);
  } else {
    res.status(404).json({ error: "File not found" });
  }
});

app.get("/health", (req, res) => res.json({ status: "OK", message: "VideoIA Server running" }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`VideoIA Server démarré sur port ${PORT}`));

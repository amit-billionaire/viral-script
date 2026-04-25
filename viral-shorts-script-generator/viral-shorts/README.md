# 🎬 Viral Shorts Script Generator

> Upload any short video → AI watches it → AI writes a viral script. Ready for YouTube Shorts or TikTok.

---

## How It Works

```
User uploads video
       ↓
FFmpeg extracts 1 frame/second (up to 30 frames)
       ↓
GPT-4o Vision analyzes all frames together
       ↓
GPT-4o writes a viral-style script with hook + suspense + payoff
       ↓
User copies / downloads the script
```

---

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 14 (App Router) + Tailwind CSS |
| API | Next.js API Routes (Edge-compatible) |
| Video Processing | FFmpeg via `fluent-ffmpeg` |
| AI Vision | OpenAI GPT-4o (multi-modal) |
| AI Scripting | OpenAI GPT-4o (text) |
| Storage | Local filesystem (tmp/) |

---

## Prerequisites

1. **Node.js 18+** — [Download](https://nodejs.org)
2. **FFmpeg** — must be installed and available in PATH
3. **OpenAI API key** — with GPT-4o access

### Install FFmpeg

**macOS (Homebrew):**
```bash
brew install ffmpeg
```

**Ubuntu / Debian:**
```bash
sudo apt update && sudo apt install ffmpeg
```

**Windows:**
Download from [ffmpeg.org](https://ffmpeg.org/download.html) and add to PATH.

**Verify:**
```bash
ffmpeg -version
```

---

## Quick Start

### 1. Clone / Download the project

```bash
cd viral-shorts
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up your API key

```bash
cp .env.example .env.local
```

Open `.env.local` and add your OpenAI key:

```
OPENAI_API_KEY=sk-your-key-here
```

> **Important:** Your OpenAI account needs access to `gpt-4o` (GPT-4o). This model supports image inputs (vision).

### 4. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Usage

1. **Drag & drop** or click to upload a video (MP4, MOV, or WebM, max 50MB)
2. Preview your video in the browser
3. Click **"Generate Viral Script"**
4. Watch the 3-stage progress: Upload → Analyze → Write
5. Read, **copy**, or **download** your viral script
6. Hit **Regenerate** for a fresh variation

---

## Project Structure

```
viral-shorts/
├── app/
│   ├── layout.tsx              # Root layout with fonts
│   ├── page.tsx                # Main frontend UI
│   ├── globals.css             # All styles (Tailwind + custom)
│   └── api/
│       ├── upload/
│       │   └── route.ts        # POST /api/upload — receives video file
│       └── generate-script/
│           └── route.ts        # POST /api/generate-script — FFmpeg + OpenAI
├── tmp/                        # Auto-created; holds uploads + frames
│   ├── uploads/                # Uploaded videos (deleted after processing)
│   └── frames/                 # Extracted JPEG frames (deleted after processing)
├── .env.example                # Template for environment variables
├── next.config.mjs
├── tailwind.config.js
├── tsconfig.json
└── package.json
```

---

## API Reference

### `POST /api/upload`

Accepts a `multipart/form-data` with field `video`.

**Response:**
```json
{
  "filename": "uuid.mp4",
  "filepath": "/absolute/path/to/tmp/uploads/uuid.mp4"
}
```

---

### `POST /api/generate-script`

Accepts JSON body: `{ "filename": "uuid.mp4" }`

**Flow:**
1. Locates the uploaded video
2. Runs FFmpeg to extract JPEG frames at 1fps (max 30)
3. Samples up to 10 frames evenly
4. Sends frames to GPT-4o Vision for description
5. Sends description to GPT-4o for script generation
6. Deletes video + frames
7. Returns result

**Response:**
```json
{
  "script": "Look, this is why...\n\nBut then...",
  "videoDescription": "A person does X which results in Y..."
}
```

---

## Prompt Engineering

The script generation uses a carefully engineered system prompt that:
- Enforces short sentences (max 8 words)
- Requires a hook → tension → revelation → payoff structure
- Bans filler words and passive descriptions
- Uses 3 hardcoded example scripts as style references
- Sets temperature to 0.85 for creative variation on regeneration

---

## Customization

### Change the AI model

In `app/api/generate-script/route.ts`:
```ts
model: 'gpt-4o',  // change to 'gpt-4o-mini' for lower cost
```

### Adjust frame rate

```ts
'-vf', 'fps=1,scale=640:-1',  // change fps=1 to fps=2 for denser sampling
```

### Modify script style

Edit `EXAMPLE_SCRIPTS` in `generate-script/route.ts` to add your own viral script examples. The model will mimic the style of whatever examples you provide.

### Change file size limit

In `app/api/upload/route.ts`:
```ts
const MAX_SIZE = 50 * 1024 * 1024;  // 50MB; change as needed
```

---

## Production Deployment

### Vercel

1. Push to GitHub
2. Import in Vercel dashboard
3. Add `OPENAI_API_KEY` to environment variables
4. **Note:** Vercel serverless functions have limited disk access. For production, use **AWS S3** for video storage and **AWS Lambda + FFmpeg layer** for frame extraction. Or use a dedicated server (Railway, Render, Fly.io).

### Self-hosted (Railway / Render / Fly.io)

These platforms support persistent disk and FFmpeg. Just add the `OPENAI_API_KEY` env var and deploy as-is.

---

## Cost Estimate (OpenAI)

Per video processed:
- Vision analysis (10 frames, `detail: low`): ~$0.003
- Script generation (600 tokens): ~$0.003
- **Total per video: ~$0.006** (less than 1 cent)

---

## Troubleshooting

| Error | Solution |
|---|---|
| `FFmpeg not found` | Install FFmpeg and ensure it's in your PATH |
| `No frames extracted` | Check FFmpeg can open your video format |
| `Invalid API key` | Verify `OPENAI_API_KEY` in `.env.local` |
| `Model not found` | Ensure your OpenAI account has GPT-4o access |
| `File too large` | Keep videos under 50MB |
| `Video not found` | Upload and generate in same session |

---

## License

MIT — free for personal and commercial use.

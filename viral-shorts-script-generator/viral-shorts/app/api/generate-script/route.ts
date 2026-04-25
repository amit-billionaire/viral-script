import { NextRequest, NextResponse } from 'next/server';
import { existsSync } from 'fs';
import { readFile, readdir, unlink, mkdir } from 'fs/promises';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';
import OpenAI from 'openai';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // 2 min timeout for Vercel

const UPLOADS_DIR = path.join(process.cwd(), 'tmp', 'uploads');
const FRAMES_DIR = path.join(process.cwd(), 'tmp', 'frames');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ─── FFmpeg frame extraction ──────────────────────────────────────────────────

function extractFrames(videoPath: string, outputDir: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const pattern = path.join(outputDir, 'frame_%03d.jpg');

    ffmpeg(videoPath)
      .outputOptions([
        '-vf', 'fps=1,scale=640:-1',     // 1 frame/sec, max 640px wide
        '-q:v', '3',                      // quality 3 (good)
        '-frames:v', '30',               // max 30 frames (covers 30s, plenty for 60s video)
      ])
      .output(pattern)
      .on('end', async () => {
        try {
          const files = (await readdir(outputDir))
            .filter(f => f.startsWith('frame_') && f.endsWith('.jpg'))
            .sort()
            .map(f => path.join(outputDir, f));
          resolve(files);
        } catch (e) {
          reject(e);
        }
      })
      .on('error', reject)
      .run();
  });
}

// ─── Vision: describe frames ──────────────────────────────────────────────────

async function describeVideo(framePaths: string[]): Promise<string> {
  if (framePaths.length === 0) {
    throw new Error('No frames extracted from video');
  }

  // Sample up to 10 frames evenly (API limit / cost)
  const sampled = sampleEvenly(framePaths, 10);

  // Convert to base64
  const imageContents: OpenAI.Chat.ChatCompletionContentPart[] = [];

  for (const fp of sampled) {
    const buf = await readFile(fp);
    const b64 = buf.toString('base64');
    imageContents.push({
      type: 'image_url',
      image_url: {
        url: `data:image/jpeg;base64,${b64}`,
        detail: 'low', // saves tokens; 'high' for detailed scenes
      },
    });
  }

  imageContents.push({
    type: 'text',
    text: `These are sequential frames from a short video (sampled at 1 fps).
Analyze what is happening throughout the entire video from start to finish.
Describe the full sequence of events in ONE concise paragraph.
Be specific: mention subjects, actions, settings, objects, and any surprising/interesting moments.
Focus on the narrative arc: what happens, what changes, what's the result or payoff.
Example format: "A person picks up a mysterious box, opens it to reveal a glowing object, then jumps back in surprise as it begins to float."
Keep it under 100 words.`,
  });

  const res = await openai.chat.completions.create({
    model: 'gpt-4o',
    max_tokens: 300,
    messages: [
      {
        role: 'user',
        content: imageContents,
      },
    ],
  });

  return res.choices[0].message.content?.trim() ?? '';
}

// ─── Script generation ────────────────────────────────────────────────────────

const EXAMPLE_SCRIPTS = `
EXAMPLE 1 (fishing reveal):
"Look, this guy has a secret most fishermen don't know.
He throws a simple box into the lake.
Waits exactly 60 seconds.
Then pulls it back out.
And what comes out… changes everything.
Because the box was filled with a special bait mix that attracts fish from 30 feet away.
In under 2 minutes, he caught 14 fish.
And nobody around him caught anything.
This is why the pros always know something you don't."

EXAMPLE 2 (life hack):
"Wait. Stop scrolling.
This woman does one thing every morning that most people ignore.
She takes a piece of paper. Writes three words.
And puts it on her mirror.
What are the three words?
They're not motivational quotes.
They're not affirmations.
They're the exact three things she needs to do that day.
Nothing more. Nothing less.
She went from overwhelmed to the most productive person in her office.
And it cost her exactly zero dollars."

EXAMPLE 3 (shocking reveal):
"Nobody believes this when they first see it.
He plants a seed in a plastic bottle.
Adds some water. Closes the cap.
Leaves it in the sun for a week.
On day 7 he opens it.
And inside? A full-grown plant.
No soil. No nutrients added. Nothing.
Scientists call it hydroponic acceleration.
But this guy figured it out in his kitchen.
And now he's feeding his entire family from 12 plastic bottles.
Don't throw away your bottles."
`;

async function generateViralScript(videoDescription: string): Promise<string> {
  const systemPrompt = `You are a master viral content writer for YouTube Shorts and TikTok.
Your scripts go viral because they follow a strict formula:
1. HOOK: First line grabs attention immediately. No setup. No introduction.
2. TENSION: Build curiosity - make the viewer NEED to know what happens next.
3. REVELATION: Deliver the surprising, satisfying payoff.
4. CALL TO ACTION: End with something that makes them want to share it.

Rules:
- SHORT sentences. Maximum 8 words per sentence. 
- NO filler words ("so", "basically", "you know")
- Each line should make the reader desperate to read the next line
- Use "he", "she", "they", or "this person" - not "the subject"
- Never say "in this video" or "watch as"
- Write ONLY the script. No labels, no stage directions, no asterisks.
- Length: 100-160 words total
- Tone: Dramatic but believable. Curious but grounded.`;

  const userPrompt = `Here are example viral scripts to guide your style:
${EXAMPLE_SCRIPTS}

Now write a new viral script for this video:
VIDEO CONTENT: "${videoDescription}"

Write the script now. Follow the hook → tension → revelation → payoff structure.
Make every single line impossible to stop reading.`;

  const res = await openai.chat.completions.create({
    model: 'gpt-4o',
    max_tokens: 600,
    temperature: 0.85,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  return res.choices[0].message.content?.trim() ?? '';
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function sampleEvenly<T>(arr: T[], n: number): T[] {
  if (arr.length <= n) return arr;
  const result: T[] = [];
  const step = (arr.length - 1) / (n - 1);
  for (let i = 0; i < n; i++) {
    result.push(arr[Math.round(i * step)]);
  }
  return result;
}

async function cleanupFiles(files: string[]) {
  await Promise.allSettled(files.map(f => unlink(f).catch(() => {})));
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const frameDir = path.join(FRAMES_DIR, Date.now().toString());
  let videoPath = '';
  let framePaths: string[] = [];

  try {
    const body = await req.json();
    const { filename } = body as { filename: string };

    if (!filename) {
      return NextResponse.json({ error: 'Missing filename' }, { status: 400 });
    }

    // Security: prevent path traversal
    const safeName = path.basename(filename);
    videoPath = path.join(UPLOADS_DIR, safeName);

    if (!existsSync(videoPath)) {
      return NextResponse.json({ error: 'Video not found. Please upload again.' }, { status: 404 });
    }

    // Create frame output directory
    await mkdir(frameDir, { recursive: true });

    // Step 1: Extract frames
    framePaths = await extractFrames(videoPath, frameDir);

    if (framePaths.length === 0) {
      throw new Error('Could not extract frames from video. Check FFmpeg installation.');
    }

    // Step 2: Describe video using GPT-4o Vision
    const videoDescription = await describeVideo(framePaths);

    if (!videoDescription) {
      throw new Error('AI could not analyze video content.');
    }

    // Step 3: Generate viral script
    const script = await generateViralScript(videoDescription);

    if (!script) {
      throw new Error('Script generation failed.');
    }

    // Cleanup
    await cleanupFiles([videoPath, ...framePaths]);
    await cleanupFiles([frameDir]);

    return NextResponse.json({ script, videoDescription });
  } catch (err: unknown) {
    console.error('Generate script error:', err);

    // Attempt cleanup even on error
    await cleanupFiles([videoPath, ...framePaths, frameDir]);

    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

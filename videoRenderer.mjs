import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ALLOWED_VOICES = new Set(['Lekha', 'Aman', 'Tara', 'Rishi', 'Samantha']);

function runCmd(bin, args, timeoutMs = 45_000) {
  return execFileAsync(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 });
}

async function getAudioDurationSec(filePath) {
  const { stdout } = await runCmd('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  const val = parseFloat(stdout.trim());
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function pickVoice(voiceChoice, lang) {
  if (ALLOWED_VOICES.has(voiceChoice)) return voiceChoice;
  if (lang === 'hi-IN') return 'Lekha';
  return 'Aman';
}

function cleanSpeechText(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/["*#_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

async function synthesizeSpeechWav({ text, voiceName, voiceLang, wpm, tmpDir, idx }) {
  const speechPath = path.join(tmpDir, `speech_${idx}.wav`);

  if (process.platform === 'darwin') {
    try {
      const aiffPath = path.join(tmpDir, `speech_${idx}.aiff`);
      await runCmd('say', ['-v', voiceName, '-r', String(wpm), '-o', aiffPath, text]);
      await runCmd('ffmpeg', ['-y', '-i', aiffPath, '-ar', '44100', '-ac', '2', speechPath]);
      const dur = await getAudioDurationSec(speechPath);
      if (dur > 0.15) return speechPath;
    } catch {
      // Fall through to Linux/fallback engines if say fails or is silent
    }
  }

  for (const bin of ['espeak-ng', 'espeak']) {
    try {
      const rawWav = path.join(tmpDir, `espeak_${idx}.wav`);
      const langFlag = voiceLang === 'hi-IN' ? 'hi' : 'en-in';
      await runCmd(bin, ['-v', langFlag, '-s', String(wpm), '-p', '54', '-w', rawWav, text]);
      await runCmd('ffmpeg', ['-y', '-i', rawWav, '-ar', '44100', '-ac', '2', speechPath]);
      const dur = await getAudioDurationSec(speechPath);
      if (dur > 0.15) return speechPath;
    } catch {
      // Try next binary
    }
  }

  return null;
}

/**
 * Renders a universal H.264 + AAC .mp4 reel from 4 scene PNG data URLs,
 * generating cross-platform TTS voiceover per scene and optional soft background music.
 */
export async function renderReelMp4({
  sceneImages = [],
  sceneTexts = [],
  secPerScene = 3,
  includeVoice = true,
  voiceName = '',
  voiceLang = 'en-IN',
  voiceRate = 1,
  includeMusic = true,
}) {
  if (!Array.isArray(sceneImages) || sceneImages.length !== 4) {
    throw new Error('4 scene frames are required to render MP4.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapar-reel-'));
  try {
    const baseSceneSec = Math.min(8, Math.max(2, Number(secPerScene) || 3));
    const resolvedVoice = pickVoice(voiceName, voiceLang);
    const wpm = Math.round(175 * Math.min(1.4, Math.max(0.75, Number(voiceRate) || 1)));

    const framePaths = [];
    const sceneAudioPaths = [];
    const sceneDurations = [];
    let voiceAudibleCount = 0;

    for (let i = 0; i < 4; i += 1) {
      const dataUrl = String(sceneImages[i] || '');
      const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      if (!base64) throw new Error(`Missing PNG data for scene ${i + 1}`);
      const imgPath = path.join(tmpDir, `scene_${i}.png`);
      fs.writeFileSync(imgPath, Buffer.from(base64, 'base64'));
      framePaths.push(imgPath);

      let spokenDur = 0;
      let speechPath = null;
      const text = cleanSpeechText(sceneTexts[i]);

      if (includeVoice && text) {
        speechPath = await synthesizeSpeechWav({
          text,
          voiceName: resolvedVoice,
          voiceLang,
          wpm,
          tmpDir,
          idx: i,
        });
        if (speechPath && fs.existsSync(speechPath)) {
          spokenDur = await getAudioDurationSec(speechPath);
          if (spokenDur > 0.15) voiceAudibleCount += 1;
        }
      }

      const targetDur = Math.max(baseSceneSec, spokenDur > 0 ? Math.ceil((spokenDur + 0.45) * 10) / 10 : baseSceneSec);
      sceneDurations.push(targetDur);

      const paddedWav = path.join(tmpDir, `audio_${i}.wav`);
      if (speechPath && fs.existsSync(speechPath)) {
        await runCmd('ffmpeg', [
          '-y',
          '-i',
          speechPath,
          '-af',
          `apad,atrim=0:${targetDur.toFixed(2)}`,
          '-ar',
          '44100',
          '-ac',
          '2',
          paddedWav,
        ]);
      } else {
        await runCmd('ffmpeg', [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'anullsrc=r=44100:cl=stereo',
          '-t',
          targetDur.toFixed(2),
          paddedWav,
        ]);
      }
      sceneAudioPaths.push(paddedWav);
    }

    // Concatenate per-scene audio cleanly
    const voiceTrackPath = path.join(tmpDir, 'voice_full.wav');
    await runCmd('ffmpeg', [
      '-y',
      '-i',
      sceneAudioPaths[0],
      '-i',
      sceneAudioPaths[1],
      '-i',
      sceneAudioPaths[2],
      '-i',
      sceneAudioPaths[3],
      '-filter_complex',
      '[0:a][1:a][2:a][3:a]concat=n=4:v=0:a=1[aout]',
      '-map',
      '[aout]',
      voiceTrackPath,
    ]);

    const totalDur = sceneDurations.reduce((acc, d) => acc + d, 0);
    const finalAudioPath = path.join(tmpDir, 'final_audio.wav');

    if (includeMusic) {
      // Soft ambient warm chord pad mixed gently under the voiceover
      const bgmExpr =
        '0.04*sin(2*PI*261.63*t)+0.03*sin(2*PI*329.63*t)+0.03*sin(2*PI*392.00*t)+0.018*sin(2*PI*523.25*t)*(0.5+0.5*sin(2*PI*2*t))';
      await runCmd('ffmpeg', [
        '-y',
        '-i',
        voiceTrackPath,
        '-f',
        'lavfi',
        '-i',
        `aevalsrc=${bgmExpr}:s=44100:d=${totalDur.toFixed(2)}`,
        '-filter_complex',
        '[0:a]volume=1.8[v];[1:a]aformat=channel_layouts=stereo,volume=0.18[m];[v][m]amix=inputs=2:duration=first:dropout_transition=2[aout]',
        '-map',
        '[aout]',
        finalAudioPath,
      ]);
    } else {
      fs.copyFileSync(voiceTrackPath, finalAudioPath);
    }

    // Build MP4 with subtle crossfade transitions between the 4 scenes
    const xfadeDur = 0.3;
    const d0 = sceneDurations[0];
    const d1 = sceneDurations[1];
    const d2 = sceneDurations[2];
    const d3 = sceneDurations[3];

    // Extend each input slightly for xfade overlap so total duration matches final_audio
    const in0 = d0 + xfadeDur;
    const in1 = d1 + xfadeDur;
    const in2 = d2 + xfadeDur;
    const in3 = d3;

    const off1 = d0;
    const off2 = d0 + d1;
    const off3 = d0 + d1 + d2;

    const filterGraph = [
      '[0:v]scale=720:1280,setsar=1,fps=30,format=yuv420p[v0]',
      '[1:v]scale=720:1280,setsar=1,fps=30,format=yuv420p[v1]',
      '[2:v]scale=720:1280,setsar=1,fps=30,format=yuv420p[v2]',
      '[3:v]scale=720:1280,setsar=1,fps=30,format=yuv420p[v3]',
      `[v0][v1]xfade=transition=fade:duration=${xfadeDur}:offset=${off1.toFixed(2)}[x01]`,
      `[x01][v2]xfade=transition=fade:duration=${xfadeDur}:offset=${off2.toFixed(2)}[x012]`,
      `[x012][v3]xfade=transition=fade:duration=${xfadeDur}:offset=${off3.toFixed(2)}[vout]`,
    ].join(';');

    const outMp4Path = path.join(tmpDir, 'vyapar-reel.mp4');
    await runCmd(
      'ffmpeg',
      [
        '-y',
        '-loop',
        '1',
        '-t',
        in0.toFixed(2),
        '-i',
        framePaths[0],
        '-loop',
        '1',
        '-t',
        in1.toFixed(2),
        '-i',
        framePaths[1],
        '-loop',
        '1',
        '-t',
        in2.toFixed(2),
        '-i',
        framePaths[2],
        '-loop',
        '1',
        '-t',
        in3.toFixed(2),
        '-i',
        framePaths[3],
        '-i',
        finalAudioPath,
        '-filter_complex',
        filterGraph,
        '-map',
        '[vout]',
        '-map',
        '4:a',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest',
        '-movflags',
        '+faststart',
        outMp4Path,
      ],
      60_000
    );

    const mp4Buffer = fs.readFileSync(outMp4Path);
    return {
      buffer: mp4Buffer,
      durationSec: Number(totalDur.toFixed(2)),
      voiceUsed: voiceAudibleCount > 0 ? resolvedVoice : 'music-only',
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

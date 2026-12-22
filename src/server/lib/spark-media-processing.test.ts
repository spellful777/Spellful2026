// @vitest-environment node
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { mediaProcessors, processSparkMedia } from './spark-media-processing';

const run = promisify(execFile);
let encoder: string;
let probe: string;
let root: string;

beforeAll(async () => { [encoder, probe] = await mediaProcessors(); });
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'spellful-media-processing-')); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

async function encode(args: string[]) {
  await run(encoder, ['-nostdin', '-v', 'error', '-threads', '1', '-filter_threads', '1', ...args], {
    timeout: 30_000, maxBuffer: 1024 * 1024,
  });
}

async function inspect(file: string) {
  const { stdout } = await run(probe, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]);
  return JSON.parse(stdout) as {
    format: { duration?: string; tags?: Record<string, string> };
    streams: { codec_type: string; codec_name: string; width?: number; height?: number }[];
  };
}

async function photo() {
  const input = join(root, 'original.png');
  await encode(['-f', 'lavfi', '-i', 'color=c=purple:s=2000x1200', '-frames:v', '1', '-threads', '1', input]);
  return input;
}

async function video(size: string, duration = '0.4', extension: 'mp4' | 'mov' = 'mp4') {
  const input = join(root, 'original.' + extension);
  await encode(['-f', 'lavfi', '-i', `color=c=purple:s=${size}:r=10`,
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=mono:sample_rate=44100',
    '-t', duration, '-c:v', 'libx264', '-threads', '1', '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac',
    '-metadata', 'comment=private-fixture-comment', '-metadata', 'location=+12.34-056.78/', input]);
  return input;
}

async function output() {
  const directory = join(root, 'processed');
  await mkdir(directory);
  return directory;
}

it('processes a real PNG into a readable bounded JPEG', async () => {
  const input = await photo();
  const directory = await output();
  await processSparkMedia(input, directory, 'photo', new AbortController().signal, 30);
  const result = join(directory, 'photo.jpg');
  expect((await readFile(result)).subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  const details = await inspect(result);
  expect(details.streams[0]).toMatchObject({ codec_type: 'video', codec_name: 'mjpeg', width: 1600, height: 960 });
  expect((await stat(result)).size).toBeLessThanOrEqual(500 * 1024);
}, 30_000);

it.each([
  ['mp4', '1920x1080', 1280, 720],
  ['mov', '1080x1920', 720, 1280],
] as const)('processes a real %s video with a poster and removes private metadata', async (extension, size, width, height) => {
  const input = await video(size, '0.4', extension);
  expect((await inspect(input)).format.tags?.comment).toBe('private-fixture-comment');
  const directory = await output();
  const duration = await processSparkMedia(input, directory, 'video', new AbortController().signal, 30);
  expect(duration).toBeGreaterThan(0);
  expect(duration).toBeLessThanOrEqual(30);
  const details = await inspect(join(directory, 'video.mp4'));
  expect(details.streams.find(stream => stream.codec_type === 'video')).toMatchObject({ codec_name: 'h264', width, height });
  expect(details.streams.find(stream => stream.codec_type === 'audio')).toMatchObject({ codec_name: 'aac' });
  expect(details.format.tags?.comment).toBeUndefined();
  expect(details.format.tags?.location).toBeUndefined();
  expect(JSON.stringify(details)).not.toContain('private-fixture-comment');
  expect((await inspect(join(directory, 'photo.jpg'))).streams[0]).toMatchObject({ codec_name: 'mjpeg', width, height });
}, 30_000);

it('rejects a real video exceeding the 30 second limit before creating output', async () => {
  const input = await video('64x64', '31');
  const directory = await output();
  await expect(processSparkMedia(input, directory, 'video', new AbortController().signal, 30))
    .rejects.toThrow('Choose a video up to 30 seconds long.');
  await expect(stat(join(directory, 'video.mp4'))).rejects.toMatchObject({ code: 'ENOENT' });
}, 30_000);

it('rejects an image submitted as video and a video submitted as photo', async () => {
  const directory = await output();
  await expect(processSparkMedia(await photo(), directory, 'video', new AbortController().signal, 30))
    .rejects.toThrow('This file does not match the selected attachment type.');
  await expect(processSparkMedia(await video('64x64'), directory, 'photo', new AbortController().signal, 30))
    .rejects.toThrow('This file does not match the selected attachment type.');
}, 30_000);

it('rejects invalid bytes instead of persisting a playable attachment', async () => {
  const input = join(root, 'not-media.mp4');
  await writeFile(input, 'This is not a video.');
  const directory = await output();
  await expect(processSparkMedia(input, directory, 'video', new AbortController().signal, 30)).rejects.toThrow();
  await expect(stat(join(directory, 'video.mp4'))).rejects.toMatchObject({ code: 'ENOENT' });
});

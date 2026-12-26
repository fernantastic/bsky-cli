import { describe, expect, it } from "vitest";
import { videoAspectRatio } from "@/lib/video-size";

function box(type: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
}

function track(width: number, height: number, turned = false, version = 0): Buffer {
  const body = Buffer.alloc(version === 1 ? 96 : 84);
  body[0] = version;
  const matrix = body.length - 44;
  body.writeInt32BE(turned ? 0 : 0x10000, matrix);
  body.writeInt32BE(turned ? 0x10000 : 0, matrix + 4);
  body.writeUInt32BE(width * 65536, body.length - 8);
  body.writeUInt32BE(height * 65536, body.length - 4);
  return box("trak", box("tkhd", body));
}

const file = (...tracks: Buffer[]) =>
  Buffer.concat([box("ftyp", Buffer.from("isom")), box("mdat", Buffer.alloc(32)), box("moov", ...tracks)]);

describe("videoAspectRatio", () => {
  it("reads the video track, past a sound track", () => {
    expect(videoAspectRatio(file(track(0, 0), track(1920, 1140)))).toEqual({ width: 1920, height: 1140 });
  });
  it("reads a version 1 header", () => {
    expect(videoAspectRatio(file(track(1280, 720, false, 1)))).toEqual({ width: 1280, height: 720 });
  });
  it("swaps the sides of a video turned by a quarter", () => {
    expect(videoAspectRatio(file(track(1920, 1080, true)))).toEqual({ width: 1080, height: 1920 });
  });
  it("says nothing for a file that is not a video", () => {
    expect(videoAspectRatio(Buffer.from("not a video at all"))).toBeUndefined();
    expect(videoAspectRatio(Buffer.alloc(0))).toBeUndefined();
  });
});

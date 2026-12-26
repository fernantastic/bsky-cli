type Box = { type: string; body: Buffer };

function* boxes(data: Buffer): Generator<Box> {
  let at = 0;
  while (at + 8 <= data.length) {
    let size = data.readUInt32BE(at);
    let head = 8;
    if (size === 1) {
      if (at + 16 > data.length) return;
      size = Number(data.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) {
      size = data.length - at;
    }
    if (size < head || at + size > data.length) return;
    yield { type: data.toString("latin1", at + 4, at + 8), body: data.subarray(at + head, at + size) };
    at += size;
  }
}

/** The size an MP4 or MOV is shown at, turned as its track says. Undefined when the file does not say. */
export function videoAspectRatio(data: Buffer): { width: number; height: number } | undefined {
  for (const moov of boxes(data)) {
    if (moov.type !== "moov") continue;
    for (const trak of boxes(moov.body)) {
      if (trak.type !== "trak") continue;
      for (const { type, body } of boxes(trak.body)) {
        // tkhd ends in a 3x3 matrix (36 bytes), then width and height as 16.16. Sound tracks have 0 by 0.
        if (type !== "tkhd" || body.length < 84) continue;
        const width = Math.round(body.readUInt32BE(body.length - 8) / 65536);
        const height = Math.round(body.readUInt32BE(body.length - 4) / 65536);
        if (!width || !height) continue;
        const matrix = body.length - 44;
        const quarterTurn = body.readInt32BE(matrix) === 0 && body.readInt32BE(matrix + 4) !== 0;
        return quarterTurn ? { width: height, height: width } : { width, height };
      }
    }
  }
  return undefined;
}

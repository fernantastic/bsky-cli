import sharp from "sharp";

// JFIF 1.01, unitless, square pixels, no thumbnail. libvips omits APP0.
const jfif = Buffer.from("ffe000104a46494600010100000100010000", "hex");

export async function prepareImage(input: Buffer, web = false) {
  const meta = await sharp(input).metadata();
  if (!web) return { data: input, aspectRatio: meta.autoOrient };
  if ((meta.pages ?? 1) > 1) throw new Error("Cannot convert animated images to a single JPEG");
  const source = sharp(input).rotate().flatten({ background: "white" })
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true });
  for (const quality of [100, 99, 98, 97, 96, 95, 92, 90, 85, 80, 75, 65, 50, 35]) {
    const { data: jpeg, info: { width, height } } = await source.clone()
      .jpeg({ quality, chromaSubsampling: "4:4:4", optimiseCoding: false })
      .toBuffer({ resolveWithObject: true });
    const data = jpeg[3] === 0xe0 ? jpeg : Buffer.concat([jpeg.subarray(0, 2), jfif, jpeg.subarray(2)]);
    if (data.length <= 2_000_000) return { data, aspectRatio: { width, height } };
  }
  throw new Error("Image exceeds the 2 MB upload limit");
}

/* eslint-disable @typescript-eslint/no-require-imports */
const { PNG } = require("pngjs"); const jsQR = require("jsqr");
const b64 = require("fs").readFileSync(0, "utf8").trim().replace(/^data:image\/png;base64,/, "");
const png = PNG.sync.read(Buffer.from(b64, "base64"));
const r = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
console.log(r ? r.data : "DECODE_FAILED");

/**
 * Small protocol over an RTCDataChannel: JSON control messages, plus images sent as
 * base64 chunks (data channels cap message size, so big frames are split).
 */
export type Control =
  | { t: "ping"; id: number; at: number }
  | { t: "pong"; id: number; at: number; peerAt: number }
  | { t: "settings"; layout: string; filter: string }
  | { t: "go"; startAt: number; shots: number; countdown: number; gap: number; layout: string; filter: string; order: string[] }
  | { t: "cancel" }
  | { t: "status"; text: string }
  | { t: "chunk"; key: string; i: number; n: number; data: string };

const CHUNK = 48_000;

export function sendControl(ch: RTCDataChannel | undefined, msg: Control) {
  if (ch?.readyState === "open") ch.send(JSON.stringify(msg));
}

async function blobToBase64(b: Blob) {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Send an image, waiting when the channel's buffer is full so nothing is dropped. */
export async function sendImage(ch: RTCDataChannel, key: string, blob: Blob) {
  const b64 = await blobToBase64(blob);
  const n = Math.ceil(b64.length / CHUNK);
  for (let i = 0; i < n; i++) {
    while (ch.bufferedAmount > 1_000_000) await new Promise((r) => setTimeout(r, 20));
    if (ch.readyState !== "open") throw new Error("connection closed");
    ch.send(JSON.stringify({ t: "chunk", key, i, n, data: b64.slice(i * CHUNK, (i + 1) * CHUNK) } satisfies Control));
  }
}

/** Collects chunks per key; returns a decoded canvas when a key completes. */
export class ImageAssembler {
  private parts = new Map<string, string[]>();
  async add(msg: Extract<Control, { t: "chunk" }>): Promise<HTMLCanvasElement | null> {
    const arr = this.parts.get(msg.key) ?? new Array<string>(msg.n);
    arr[msg.i] = msg.data;
    this.parts.set(msg.key, arr);
    if (arr.filter((x) => x !== undefined).length < msg.n) return null;
    this.parts.delete(msg.key);
    const bin = atob(arr.join(""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    bmp.close();
    return c;
  }
}

export function canvasToJpeg(c: HTMLCanvasElement, q = 0.88) {
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", q));
}

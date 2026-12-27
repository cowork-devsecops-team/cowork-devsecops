import { createHmac, randomBytes } from "node:crypto";
import { InMemoryScanStore, signQr, verifyQr } from "../src/services/qr";
import { verifyQrBody } from "../src/schemas/qr";

const KEY = randomBytes(32).toString("hex");
const NOW = 1_800_000_000;
const slot = { bid: "booking-1", nbf: NOW, exp: NOW + 3600 };

describe("QR signe", () => {
  it("accepte un QR valide dans son creneau", () => {
    const res = verifyQr(signQr(slot, KEY), KEY, NOW + 10);
    expect(res.ok).toBe(true);
  });

  it("refuse un QR falsifie (payload modifie)", () => {
    const [, sig] = signQr(slot, KEY).split(".");
    const forgedBody = Buffer.from(JSON.stringify({ jti: "x", bid: "booking-2", nbf: NOW, exp: NOW + 3600 })).toString("base64url");
    const res = verifyQr(`${forgedBody}.${sig}`, KEY, NOW + 10);
    expect(res).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("refuse un QR signe avec une autre cle", () => {
    const res = verifyQr(signQr(slot, "autre-cle-autre-cle-autre-cle-autre-cle"), KEY, NOW + 10);
    expect(res).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("refuse un QR avant le creneau", () => {
    expect(verifyQr(signQr(slot, KEY), KEY, NOW - 1)).toEqual({ ok: false, reason: "not_yet_valid" });
  });

  it("refuse un QR apres le creneau", () => {
    expect(verifyQr(signQr(slot, KEY), KEY, NOW + 3601)).toEqual({ ok: false, reason: "expired" });
  });

  it("refuse un jeton mal forme", () => {
    expect(verifyQr("n-importe-quoi", KEY, NOW)).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuse le rejeu : le meme jeton ne passe qu'une fois", async () => {
    const store = new InMemoryScanStore();
    const res = verifyQr(signQr(slot, KEY), KEY, NOW + 10);
    if (!res.ok) throw new Error("QR devrait etre valide");
    expect(await store.markUsed(res.payload.jti, res.payload.bid)).toBe(true);
    expect(await store.markUsed(res.payload.jti, res.payload.bid)).toBe(false);
  });

  // --- Validation de jti ---

  it("refuse un payload dont jti est absent", () => {
    const body = Buffer.from(JSON.stringify({ bid: "booking-1", nbf: NOW, exp: NOW + 3600 })).toString("base64url");
    const sig = createHmac("sha256", KEY).update(body).digest().toString("base64url");
    expect(verifyQr(`${body}.${sig}`, KEY, NOW + 10)).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuse un payload dont jti est null", () => {
    const body = Buffer.from(JSON.stringify({ jti: null, bid: "booking-1", nbf: NOW, exp: NOW + 3600 })).toString("base64url");
    const sig = createHmac("sha256", KEY).update(body).digest().toString("base64url");
    expect(verifyQr(`${body}.${sig}`, KEY, NOW + 10)).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuse un payload dont jti est un nombre", () => {
    const body = Buffer.from(JSON.stringify({ jti: 42, bid: "booking-1", nbf: NOW, exp: NOW + 3600 })).toString("base64url");
    const sig = createHmac("sha256", KEY).update(body).digest().toString("base64url");
    expect(verifyQr(`${body}.${sig}`, KEY, NOW + 10)).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuse un payload dont jti est une chaine vide", () => {
    const body = Buffer.from(JSON.stringify({ jti: "", bid: "booking-1", nbf: NOW, exp: NOW + 3600 })).toString("base64url");
    const sig = createHmac("sha256", KEY).update(body).digest().toString("base64url");
    expect(verifyQr(`${body}.${sig}`, KEY, NOW + 10)).toEqual({ ok: false, reason: "malformed" });
  });

  // --- Unicite de jti ---

  it("deux appels successifs a signQr sans jti fourni produisent des jti distincts", () => {
    const t1 = signQr(slot, KEY);
    const t2 = signQr(slot, KEY);
    const r1 = verifyQr(t1, KEY, NOW + 10);
    const r2 = verifyQr(t2, KEY, NOW + 10);
    if (!r1.ok || !r2.ok) throw new Error("Les deux tokens devraient etre valides");
    expect(r1.payload.jti).not.toBe(r2.payload.jti);
  });

  it("ScanStore accepte independamment deux tokens avec des jti differents", async () => {
    const store = new InMemoryScanStore();
    const t1 = signQr(slot, KEY);
    const t2 = signQr(slot, KEY);
    const r1 = verifyQr(t1, KEY, NOW + 10);
    const r2 = verifyQr(t2, KEY, NOW + 10);
    if (!r1.ok || !r2.ok) throw new Error("Les deux tokens devraient etre valides");
    expect(await store.markUsed(r1.payload.jti, r1.payload.bid)).toBe(true);
    expect(await store.markUsed(r2.payload.jti, r2.payload.bid)).toBe(true);
    // Rejeu de chacun bloque
    expect(await store.markUsed(r1.payload.jti, r1.payload.bid)).toBe(false);
    expect(await store.markUsed(r2.payload.jti, r2.payload.bid)).toBe(false);
  });
});

describe("schema verifyQrBody — contrat strict de POST /qr/verify", () => {
  it("accepte un body contenant uniquement un token non vide", () => {
    expect(verifyQrBody.safeParse({ token: "abc.def" }).success).toBe(true);
  });

  it("refuse un body vide", () => {
    expect(verifyQrBody.safeParse({}).success).toBe(false);
  });

  it("refuse un token vide", () => {
    expect(verifyQrBody.safeParse({ token: "" }).success).toBe(false);
  });

  it("refuse un token absent", () => {
    expect(verifyQrBody.safeParse({ autre: "x" }).success).toBe(false);
  });

  it("refuse un champ inconnu en plus du token", () => {
    expect(verifyQrBody.safeParse({ token: "abc.def", foo: "bar" }).success).toBe(false);
  });

  it("refuse un token non-string", () => {
    expect(verifyQrBody.safeParse({ token: 42 }).success).toBe(false);
  });
});

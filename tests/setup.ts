import crypto from "crypto";

process.env.NODE_ENV = "test";
process.env.QR_SIGNING_KEY ??= crypto.randomBytes(32).toString("hex");
process.env.JWT_SECRET ??= crypto.randomBytes(32).toString("hex");

process.env.CORS_ORIGINS = "http://localhost:5173";

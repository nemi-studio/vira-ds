import { createHash } from "crypto";
import { connectToDB } from "@/lib/mongoose";
import ViraApiKey from "@/models/ViraApiKey";

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

// Matches a 64-character lowercase hex string — the output of SHA-256.
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

let migrationRan = false;

/**
 * One-time migration: find any stored key that is not already a SHA-256 hash,
 * hash it in place, and populate keyPreview from the plaintext before discarding it.
 * Safe to call on every cold start — exits immediately after the first run per process.
 */
export async function migrateApiKeys(): Promise<void> {
  if (migrationRan) return;
  migrationRan = true;

  try {
    await connectToDB();

    const plaintext = await ViraApiKey.find({ key: { $not: SHA256_HEX_RE } })
      .select("_id key")
      .lean() as Array<{ _id: unknown; key: string }>;

    if (plaintext.length === 0) return;

    console.log(`[migrateApiKeys] Hashing ${plaintext.length} plaintext API key(s).`);

    await ViraApiKey.bulkWrite(
      plaintext.map((rec) => ({
        updateOne: {
          filter: { _id: rec._id },
          update: {
            $set: {
              key: hashApiKey(rec.key),
              keyPreview: rec.key.substring(0, 12),
            },
          },
        },
      }))
    );

    console.log(`[migrateApiKeys] Migrated ${plaintext.length} key(s) to SHA-256 hashes.`);
  } catch (err) {
    console.error("[migrateApiKeys] Migration failed:", err);
  }
}

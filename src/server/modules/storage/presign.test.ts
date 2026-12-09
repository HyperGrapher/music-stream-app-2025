import assert from "node:assert/strict";
import { test } from "node:test";

import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

test("a presigned PUT with ContentLength signs content-length (SEC-06)", async () => {
  const client = new S3Client({ region: "auto", endpoint: "https://example.r2.test", credentials: { accessKeyId: "a", secretAccessKey: "b" } });
  const url = await getSignedUrl(client, new PutObjectCommand({ Bucket: "b", Key: "k", ContentType: "audio/mpeg", ContentLength: 1234 }), { expiresIn: 900 });
  assert.match(decodeURIComponent(new URL(url).searchParams.get("X-Amz-SignedHeaders") ?? ""), /content-length/);
});

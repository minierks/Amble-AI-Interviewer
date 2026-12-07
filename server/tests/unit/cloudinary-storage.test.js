const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable, Writable } = require("node:stream");
process.env.CLOUDINARY_URL = "cloudinary://test:test@unit-test";
const cloudinary = require("cloudinary").v2;
const { encodeLocator, decodeLocator } = require("../../src/services/storage/cloudinary.storage");

test("Cloudinary asset locator round-trips private storage metadata", () => {
  const locator = encodeLocator({
    publicId: "amble/audio/folder/asset-id",
    resourceType: "video",
    format: "webm",
  });

  assert.deepEqual(decodeLocator(locator), {
    publicId: "amble/audio/folder/asset-id",
    resourceType: "video",
    format: "webm",
  });
});

test("Cloudinary locator parser rejects malformed and unsupported assets", () => {
  assert.equal(decodeLocator("uploads/resumes/resume.pdf"), null);
  assert.equal(decodeLocator("cloudinary:v1:not-base64-json"), null);
  assert.equal(
    decodeLocator(encodeLocator({ publicId: "asset", resourceType: "image", format: "png" })),
    null
  );
});

test("resume uploads use private Cloudinary assets and persist the returned locator", async () => {
  const originalUploadStream = cloudinary.uploader.upload_stream;
  let uploadOptions;
  cloudinary.uploader.upload_stream = (options, callback) => {
    uploadOptions = options;
    return {
      end(buffer) {
        assert.deepEqual(buffer, Buffer.from("pdf"));
        callback(null, {
          public_id: "amble/resumes/resume.pdf",
          resource_type: "raw",
          format: "pdf",
          bytes: 3,
        });
      },
    };
  };

  try {
    const storage = require("../../src/services/storage/cloudinary.storage");
    const uploaded = await storage.uploadBuffer(Buffer.from("pdf"), {
      resourceType: "raw",
      subfolder: "resumes",
      extension: ".pdf",
    });

    assert.equal(uploadOptions.resource_type, "raw");
    assert.equal(uploadOptions.type, "authenticated");
    assert.equal(decodeLocator(uploaded.locator).publicId, "amble/resumes/resume.pdf");
    assert.equal(uploaded.bytes, 3);
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
  }
});

test("private download URLs are short-lived authenticated asset URLs", () => {
  const originalPrivateDownloadUrl = cloudinary.utils.private_download_url;
  let downloadOptions;
  cloudinary.utils.private_download_url = (publicId, format, options) => {
    downloadOptions = { publicId, format, ...options };
    return "https://private-download.example";
  };

  try {
    const storage = require("../../src/services/storage/cloudinary.storage");
    const before = Math.floor(Date.now() / 1000);
    const locator = encodeLocator({
      publicId: "amble/resumes/resume.pdf",
      resourceType: "raw",
      format: "pdf",
    });

    assert.equal(storage.getPrivateDownloadUrl(locator, 60), "https://private-download.example");
    assert.equal(downloadOptions.publicId, "amble/resumes/resume.pdf");
    assert.equal(downloadOptions.format, "pdf");
    assert.equal(downloadOptions.resource_type, "raw");
    assert.equal(downloadOptions.type, "authenticated");
    assert.ok(downloadOptions.expires_at >= before + 60);
    assert.ok(downloadOptions.expires_at <= before + 61);
  } finally {
    cloudinary.utils.private_download_url = originalPrivateDownloadUrl;
  }
});

test("audio uploads stream to private Cloudinary video assets", async () => {
  const originalUploadChunkedStream = cloudinary.uploader.upload_chunked_stream;
  let uploadOptions;
  let received = Buffer.alloc(0);
  cloudinary.uploader.upload_chunked_stream = (options, callback) => {
    uploadOptions = options;
    return new Writable({
      write(chunk, encoding, done) {
        received = Buffer.concat([received, chunk]);
        done();
      },
      final(done) {
        callback(null, {
          public_id: "amble/audio/recording",
          resource_type: "video",
          format: "webm",
          bytes: received.length,
        });
        done();
      },
    });
  };

  try {
    const storage = require("../../src/services/storage/cloudinary.storage");
    const engine = storage.createAudioMulterStorage();
    const file = { stream: Readable.from(Buffer.from("audio")) };
    const uploaded = await new Promise((resolve, reject) => {
      engine._handleFile({}, file, (error, info) => (error ? reject(error) : resolve(info)));
    });

    assert.equal(uploadOptions.resource_type, "video");
    assert.equal(uploadOptions.type, "authenticated");
    assert.deepEqual(received, Buffer.from("audio"));
    assert.equal(decodeLocator(uploaded.path).publicId, "amble/audio/recording");
    assert.equal(uploaded.size, 5);
  } finally {
    cloudinary.uploader.upload_chunked_stream = originalUploadChunkedStream;
  }
});

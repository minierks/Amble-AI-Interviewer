const { v4: uuidv4 } = require("uuid");
const cloudinary = require("cloudinary").v2;
const env = require("../../config/env");

const hasIndividualCredentials = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
);
const cloudinaryConfigured = Boolean(env.CLOUDINARY_URL || hasIndividualCredentials);

if (env.CLOUDINARY_URL) {
  cloudinary.config({ secure: true });
} else if (hasIndividualCredentials) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

const encodeLocator = ({ publicId, resourceType, format }) => {
  const payload = Buffer.from(JSON.stringify({ publicId, resourceType, format })).toString("base64url");
  return `cloudinary:v1:${payload}`;
};

const decodeLocator = (locator) => {
  if (typeof locator !== "string" || !locator.startsWith("cloudinary:v1:")) return null;
  try {
    const parsed = JSON.parse(Buffer.from(locator.slice("cloudinary:v1:".length), "base64url").toString("utf8"));
    if (
      typeof parsed.publicId !== "string" ||
      !parsed.publicId ||
      !["raw", "video"].includes(parsed.resourceType) ||
      (parsed.format !== null && typeof parsed.format !== "string")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const uploadBuffer = (buffer, { resourceType, subfolder, extension = "" }) => {
  if (!cloudinaryConfigured) {
    throw new Error("Cloudinary is not configured.");
  }
  const publicId = `${env.CLOUDINARY_FOLDER}/${subfolder}/${uuidv4()}${extension}`;
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      { resource_type: resourceType, type: "authenticated", public_id: publicId, overwrite: false },
      (error, result) => {
        if (error) return reject(error);
        if (!result?.public_id || !result.resource_type) {
          return reject(new Error("Cloudinary returned no valid result for the resume upload."));
        }
        resolve({
          locator: encodeLocator({
            publicId: result.public_id,
            resourceType: result.resource_type,
            format: result.format || null,
          }),
          publicId: result.public_id,
          resourceType: result.resource_type,
          format: result.format || null,
          bytes: result.bytes,
        });
      }
    ).end(buffer);
  });
};

const uploadAudioStream = (inputStream, callback) => {
  if (!cloudinaryConfigured) {
    throw new Error("Cloudinary is not configured.");
  }
  const publicId = `${env.CLOUDINARY_FOLDER}/audio/${uuidv4()}`;
  let callbackCalled = false;
  const finish = (error, result) => {
    if (callbackCalled) return;
    callbackCalled = true;
    if (error) return callback(error);
    if (!result?.public_id || !result.resource_type) {
      return callback(new Error("Cloudinary returned no valid result for the audio upload."));
    }
    callback(null, {
      path: encodeLocator({
        publicId: result.public_id,
        resourceType: result.resource_type,
        format: result.format || null,
      }),
      filename: result.public_id.split("/").pop(),
      size: result.bytes,
      cloudinaryPublicId: result.public_id,
      cloudinaryResourceType: result.resource_type,
      cloudinaryFormat: result.format || null,
    });
  };
  const uploadStream = cloudinary.uploader.upload_chunked_stream(
    {
      resource_type: "video",
      type: "authenticated",
      public_id: publicId,
      overwrite: false,
    },
    finish
  );
  uploadStream.once("error", finish);
  inputStream.on("error", (error) => uploadStream.destroy(error));
  inputStream.pipe(uploadStream);
};

const getPrivateDownloadUrl = (locator, expiresInSeconds = 300) => {
  const asset = decodeLocator(locator);
  if (!asset) throw new Error("Invalid Cloudinary asset locator.");
  return cloudinary.utils.private_download_url(asset.publicId, asset.format, {
    resource_type: asset.resourceType,
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
  });
};

const openPrivateDownload = async (locator) => {
  const response = await fetch(getPrivateDownloadUrl(locator), {
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok || !response.body) {
    throw new Error(`Cloudinary download failed with HTTP ${response.status}.`);
  }
  return {
    stream: require("stream").Readable.fromWeb(response.body),
    contentType: response.headers.get("content-type"),
    contentLength: response.headers.get("content-length"),
  };
};

const deleteAsset = async (locator) => {
  const asset = decodeLocator(locator);
  if (!asset) return false;
  const result = await cloudinary.uploader.destroy(asset.publicId, {
    resource_type: asset.resourceType,
    type: "authenticated",
    invalidate: true,
  });
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary asset deletion returned "${result.result}".`);
  }
  return result.result === "ok";
};

const createAudioMulterStorage = () => ({
  _handleFile(req, file, callback) {
    try {
      uploadAudioStream(file.stream, callback);
    } catch (error) {
      callback(error);
    }
  },
  _removeFile(req, file, callback) {
    if (!file.cloudinaryPublicId) return callback(null);
    cloudinary.uploader.destroy(file.cloudinaryPublicId, {
      resource_type: file.cloudinaryResourceType,
      type: "authenticated",
      invalidate: true,
    }).then(() => callback(null), callback);
  },
});

module.exports = {
  cloudinaryConfigured,
  encodeLocator,
  decodeLocator,
  uploadBuffer,
  getPrivateDownloadUrl,
  openPrivateDownload,
  deleteAsset,
  createAudioMulterStorage,
};

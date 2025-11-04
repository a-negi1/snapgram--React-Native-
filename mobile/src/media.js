import { File, UploadType } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { createVideoPlayer } from "expo-video";
import { authHeaders, decodeResponse, endpoint, request } from "./api";

const cloud = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
const preset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
const megabyte = 1024 * 1024;
const videoTypes = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" };

export async function pickMedia(mediaTypes) {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes, videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
  });
  return result.canceled ? null : result.assets[0];
}

export async function uploadMedia(asset, onProgress) {
  if (!cloud || !preset) throw new Error("Set the Cloudinary cloud name and upload preset in mobile/.env.local.");
  const mediaType = asset.type === "video" ? "video" : "image";
  const result = await new File(asset.uri).upload(`https://api.cloudinary.com/v1_1/${cloud}/${mediaType}/upload`, {
    uploadType: UploadType.MULTIPART,
    fieldName: "file",
    mimeType: asset.mimeType,
    parameters: { upload_preset: preset, folder: "snapgram" },
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) onProgress?.(Math.min(100, Math.round(bytesSent * 100 / totalBytes)));
    },
  });
  const data = decodeResponse(result.status, result.body);
  if (!data?.secure_url) throw new Error("Cloudinary did not return a media URL.");
  return { url: data.secure_url, mediaType };
}

async function asJpeg(source, width, height, maxSize) {
  const context = ImageManipulator.manipulate(source);
  let image;
  let saved;
  try {
    if (Math.max(width, height) > maxSize) {
      context.resize(width > height ? { width: maxSize } : { height: maxSize });
    }
    image = await context.renderAsync();
    saved = await image.saveAsync({ base64: true, compress: 0.8, format: SaveFormat.JPEG });
    return `data:image/jpeg;base64,${saved.base64}`;
  } finally {
    image?.release();
    context.release();
    if (saved?.uri) {
      try { new File(saved.uri).delete(); } catch { /* The cache will be cleared by the OS. */ }
    }
  }
}

async function sampleFrames(source, count, signal, durationHint) {
  const player = createVideoPlayer(null);
  let frames = [];
  try {
    await player.replaceAsync(source);
    if (signal?.aborted) return [];
    const duration = player.duration || durationHint;
    const times = Array.from({ length: count }, (_, i) => {
      return Number.isFinite(duration) && duration > 0 ? duration * (i + 1) / (count + 1) : i;
    });
    frames = await player.generateThumbnailsAsync(times, { maxWidth: 768, maxHeight: 768 });
    const images = [];
    for (const frame of frames) {
      if (signal?.aborted) return [];
      images.push(await asJpeg(frame, frame.width, frame.height, 768));
    }
    return images;
  } finally {
    frames.forEach(frame => frame.release());
    player.release();
  }
}

export async function captionImage(asset) {
  if (asset.type === "video") {
    const [image] = await sampleFrames(asset.uri, 1, undefined, asset.duration / 1000);
    if (!image) throw new Error("Could not read a frame from this video.");
    return image;
  }
  return asJpeg(asset.uri, asset.width, asset.height, 1280);
}

export function videoMime(asset) {
  const extension = (asset.fileName || asset.uri).split(".").at(-1)?.toLowerCase();
  return Object.values(videoTypes).includes(asset.mimeType) ? asset.mimeType : videoTypes[extension];
}

export async function explainMedia({ item, asset, question, signal }) {
  const send = body => request("/api/context/explain", { method: "POST", body, signal });
  const text = question.trim();
  if (asset && asset.type !== "video") {
    return send({ question: text, mediaDataURL: await captionImage(asset) });
  }
  const stored = item && (item.videoURL ? { reelId: item._id } : { postId: item._id });
  const source = asset?.uri || item?.videoURL || (item?.mediaType === "video" ? item.imageURL : null);
  try {
    if (stored) return await send({ ...stored, question: text });
    const file = new File(asset.uri);
    const mime = videoMime(asset);
    if (!mime) throw new Error("Choose an MP4, MOV, or WebM video.");
    if ((asset.fileSize || file.size) > 200 * megabyte) throw new Error("Choose a video up to 200 MB.");
    const result = await file.upload(endpoint(`/api/context/explain?question=${encodeURIComponent(text)}`), {
      uploadType: UploadType.BINARY_CONTENT,
      headers: { ...(await authHeaders()), "Content-Type": mime },
      mimeType: mime,
      httpMethod: "POST", signal,
    });
    return decodeResponse(result.status, result.body);
  } catch (error) {
    if (!source || error.data?.code !== "VIDEO_FRAMES_REQUIRED") throw error;
    const fallbackFrames = await sampleFrames(source, 4, signal, asset?.duration / 1000);
    if (!fallbackFrames.length) throw error;
    return send({ ...(stored || { videoFramesOnly: true }), question: text, fallbackFrames });
  }
}

export function thumbnail(item) {
  if (!item.videoURL && item.mediaType !== "video") return item.imageURL;
  const url = item.videoURL || item.imageURL;
  if (!url?.includes("/video/upload/")) return undefined;
  return url.split("?")[0].replace("/video/upload/", "/video/upload/so_0,w_480,c_limit/").replace(/\.[^./]+$/, ".jpg");
}

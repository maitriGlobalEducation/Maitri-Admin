// export interface UploadedMedia {
//   url: string;
//   publicId: string;
// }

// interface SignatureResponse {
//   success: boolean;
//   data: {
//     signature: string;
//     timestamp: number;
//     folder: string;
//     cloudName: string;
//     apiKey: string;
//   };
//   message?: string;
// }

// interface CloudinaryUploadResponse {
//   secure_url: string;
//   public_id: string;
//   width: number;
//   height: number;
//   format: string;
//   bytes: number;
// }

// const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

// const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// export type MediaType =
//   | "blogs"
//   | "scholarships"
//   | "countries"
//   | "events"
//   | "testimonials"
//   | "homepage"
//   | "universities"
//   | "career-choices"
//   | "explore-campuses"
//   | "explore-areas"
//   | "explore-brands"
//   | "explore-institutes"
//   | "explore-categories"
//   | "explore-courses"
//   | "explore-course-categories";

// export async function uploadImage(
//   file: File,
//   type: MediaType,
// ): Promise<UploadedMedia> {
//   validateImage(file);

//   // 1. Get a short-lived signature from our server.
//   // const signResponse = await fetch("/api/cms/media/sign", {
//   const signResponse = await fetch("/api/cms/media/sign/aws", {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify({
//       type,
//     }),
//   });

//   const signResult: SignatureResponse = await signResponse.json();

//   if (!signResponse.ok || !signResult.success) {
//     throw new Error(signResult.message ?? "Failed to prepare image upload");
//   }

//   const { signature, timestamp, folder, cloudName, apiKey } = signResult.data;

//   // 2. Build Cloudinary upload payload.
//   const formData = new FormData();

//   formData.append("file", file);
//   formData.append("api_key", apiKey);
//   formData.append("timestamp", timestamp.toString());
//   formData.append("signature", signature);
//   formData.append("folder", folder);

//   // 3. Upload directly from the browser to Cloudinary.
//   const uploadResponse = await fetch(
//     `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
//     {
//       method: "POST",
//       body: formData,
//     },
//   );

//   const result: CloudinaryUploadResponse = await uploadResponse.json();

//   if (!uploadResponse.ok) {
//     throw new Error("Failed to upload image");
//   }

//   return {
//     url: result.secure_url,
//     publicId: result.public_id,
//   };
// }

// function validateImage(file: File) {
//   if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
//     throw new Error("Only JPG, PNG and WebP images are allowed");
//   }

//   if (file.size > MAX_IMAGE_SIZE) {
//     throw new Error("Image must be smaller than 10 MB");
//   }
// }

// export async function uploadVideo(
//   file: File,
//   type: MediaType = "homepage",
// ): Promise<UploadedMedia> {
//   const MAX_SIZE = 100 * 1024 * 1024;
//   const ALLOWED_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

//   if (!ALLOWED_TYPES.includes(file.type)) {
//     throw new Error("Please upload an MP4, WebM, or MOV video.");
//   }

//   if (file.size > MAX_SIZE) {
//     throw new Error("Video size must not exceed 100 MB.");
//   }

//   // const signResponse = await fetch("/api/cms/media/sign", {
//   const signResponse = await fetch("/api/cms/media/sign/aws", {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify({ type }),
//   });

//   const signResult: SignatureResponse = await signResponse.json();

//   if (!signResponse.ok || !signResult.success) {
//     throw new Error(signResult.message ?? "Failed to prepare video upload");
//   }

//   // Read the configuration from data, just like uploadImage().
//   const { signature, timestamp, folder, cloudName, apiKey } = signResult.data;

//   const formData = new FormData();

//   formData.append("file", file);
//   formData.append("api_key", apiKey);
//   formData.append("timestamp", timestamp.toString());
//   formData.append("signature", signature);
//   formData.append("folder", folder);

//   const response = await fetch(
//     `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
//     {
//       method: "POST",
//       body: formData,
//     },
//   );

//   const result = await response.json();

//   if (!response.ok) {
//     throw new Error(result.error?.message ?? "Failed to upload video");
//   }

//   return {
//     url: result.secure_url,
//     publicId: result.public_id,
//   };
// }

export interface UploadedMedia {
  url: string;
  publicId: string;
  key?: string;
  contentType?: string;
  size?: number;
}

interface S3SigningResponse {
  success: boolean;
  data: {
    uploadUrl: string;
    key: string;
    url: string;
    contentType: string;
    size: number;
  };
  message?: string;
}

export type MediaType =
  | "blogs"
  | "scholarships"
  | "countries"
  | "events"
  | "testimonials"
  | "homepage"
  | "universities"
  | "career-choices"
  | "explore-campuses"
  | "explore-areas"
  | "explore-brands"
  | "explore-institutes"
  | "explore-categories"
  | "explore-courses"
  | "explore-course-categories";

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

async function uploadToS3(
  file: File,
  type: MediaType,
  allowedTypes: string[],
  maxSize: number,
  fileLabel: string,
): Promise<UploadedMedia> {
  if (!allowedTypes.includes(file.type)) {
    throw new Error(`Unsupported ${fileLabel} format`);
  }

  if (file.size > maxSize) {
    throw new Error(
      `${fileLabel} must not exceed ${maxSize / (1024 * 1024)} MB`,
    );
  }

  const signResponse = await fetch("/api/cms/media/sign/aws", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    }),
  });

  const signResult: S3SigningResponse = await signResponse.json();

  if (!signResponse.ok || !signResult.success) {
    throw new Error(signResult.message || "Failed to prepare file upload");
  }

  const { uploadUrl, key, url, contentType, size } = signResult.data;

  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    body: file,
  });

  if (!uploadResponse.ok) {
    throw new Error("Failed to upload file to S3");
  }

  return {
    url,
    publicId: key,
    key,
    contentType,
    size,
  };
}

export async function uploadImage(
  file: File,
  type: MediaType,
): Promise<UploadedMedia> {
  return uploadToS3(file, type, ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE, "Image");
}

export async function uploadVideo(
  file: File,
  type: MediaType = "homepage",
): Promise<UploadedMedia> {
  return uploadToS3(file, type, ALLOWED_VIDEO_TYPES, MAX_VIDEO_SIZE, "Video");
}

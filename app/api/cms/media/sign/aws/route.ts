import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { awsCredentialsProvider } from "@vercel/oidc-aws-credentials-provider";
import { authorizeAdmin } from "@/lib/api-auth";

export const runtime = "nodejs";

const allowedFolders = {
  blogs: "maitri/blogs",
  universities: "maitri/universities",
  scholarships: "maitri/scholarships",
  countries: "maitri/countries",
  events: "maitri/events",
  testimonials: "maitri/testimonials",
  homepage: "maitri/homepage",
  "career-choices": "maitri/career-choices",
  "explore-campuses": "maitri/explore/campuses",
  "explore-areas": "maitri/explore/areas",
  "explore-brands": "maitri/explore/brands",
  "explore-institutes": "maitri/explore/institutes",
  "explore-categories": "maitri/explore/categories",
  "explore-courses": "maitri/explore/courses",
  "explore-course-categories": "maitri/explore/course-categories",
} as const;

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;

const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];

const allowedVideoTypes = ["video/mp4", "video/webm", "video/quicktime"];

const s3 = new S3Client({
  region: process.env.AWS_REGION!,
  credentials: awsCredentialsProvider({
    roleArn: process.env.AWS_ROLE_ARN!,
  }),
});

export async function POST(request: NextRequest) {
  const { response } = await authorizeAdmin();

  if (response) return response;

  try {
    const body = await request.json();

    const { type, fileName, contentType, size } = body;

    const folder = allowedFolders[type as keyof typeof allowedFolders];

    if (!folder) {
      return NextResponse.json(
        { success: false, message: "Invalid media type" },
        { status: 400 },
      );
    }

    if (
      typeof fileName !== "string" ||
      typeof contentType !== "string" ||
      typeof size !== "number" ||
      !Number.isFinite(size) ||
      size <= 0
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid file information" },
        { status: 400 },
      );
    }

    const isImage = allowedImageTypes.includes(contentType);
    const isVideo = allowedVideoTypes.includes(contentType);

    if (!isImage && !isVideo) {
      return NextResponse.json(
        { success: false, message: "Unsupported file type" },
        { status: 400 },
      );
    }

    if (isImage && size > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        { success: false, message: "Image must not exceed 10 MB" },
        { status: 400 },
      );
    }

    if (isVideo && size > MAX_VIDEO_SIZE) {
      return NextResponse.json(
        { success: false, message: "Video must not exceed 100 MB" },
        { status: 400 },
      );
    }

    const extension = fileName.split(".").pop()?.toLowerCase();

    const allowedExtensions = isImage
      ? ["jpg", "jpeg", "png", "webp"]
      : ["mp4", "webm", "mov"];

    if (!extension || !allowedExtensions.includes(extension)) {
      return NextResponse.json(
        { success: false, message: "Invalid file extension" },
        { status: 400 },
      );
    }

    const key = `public/${folder}/${randomUUID()}.${extension}`;

    const command = new PutObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET!,
      Key: key,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    });

    const uploadUrl = await getSignedUrl(s3, command, {
      expiresIn: 300,
    });

    // const region = process.env.AWS_REGION!;
    // const bucket = process.env.AWS_S3_BUCKET!;

    const cloudFrontDomain = process.env.AWS_CLOUDFRONT_DOMAIN;

    if (!cloudFrontDomain) {
      throw new Error("CloudFront domain is not configured");
    }

    const url = `https://${cloudFrontDomain}/${key
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;

    return NextResponse.json({
      success: true,
      data: {
        uploadUrl,
        key,
        url,
        contentType,
        size,
      },
    });
  } catch (error) {
    console.error("S3 SIGNING ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to prepare S3 upload",
      },
      { status: 500 },
    );
  }
}

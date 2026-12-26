import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { awsCredentialsProvider } from "@vercel/oidc-aws-credentials-provider";

const s3 = new S3Client({
  region: process.env.AWS_REGION!,
  credentials: awsCredentialsProvider({
    roleArn: process.env.AWS_ROLE_ARN!,
  }),
});

export async function GET() {
  try {
    const result = await s3.send(
      new ListObjectsV2Command({
        Bucket: process.env.AWS_S3_BUCKET!,
        Prefix: "public/",
        MaxKeys: 10,
      }),
    );

    return Response.json({
      success: true,
      message: "Successfully connected to AWS S3!",
      files: result.Contents?.map((file) => file.Key) ?? [],
    });
  } catch (error) {
    console.error("AWS S3 connection error:", error);

    return Response.json(
      {
        success: false,
        message: "Could not connect to AWS S3.",
      },
      { status: 500 },
    );
  }
}

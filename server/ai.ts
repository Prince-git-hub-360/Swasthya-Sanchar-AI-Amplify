import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

let bedrockProvider: ReturnType<typeof createAmazonBedrock> | undefined;

export function getBedrockModel(overrideModelId?: string) {
  bedrockProvider ??= createAmazonBedrock({
    region: process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? "ap-south-1",
    credentialProvider: fromNodeProviderChain(),
  });

  const modelId =
    overrideModelId ??
    process.env.BEDROCK_MODEL_ID ??
    process.env.AI_MODEL_ID ??
    "apac.amazon.nova-lite-v1:0";

  return {
    model: bedrockProvider(modelId),
    modelId,
  };
}

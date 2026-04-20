import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function POST(req: Request) {
  try {
    const { prompt } = await req.json();

    const response = await openai.images.generate({
      model: "dall-e-3",
      prompt,
      n: 1,
      size: "1024x1024",
    });

    const url = response.data?.[0]?.url;
    if (!url) throw new Error("No image URL returned from OpenAI");

    return Response.json({ url });
  } catch (error: any) {
    return new Response(`Image generation failed: ${error.message}`, { status: 500 });
  }
}
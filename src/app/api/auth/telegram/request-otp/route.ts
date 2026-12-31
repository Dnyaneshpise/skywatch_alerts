import { NextResponse } from "next/server";
import {
  createOtpRequest,
  TelegramAuthError,
} from "@/lib/server/telegramAuth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string };
    const username = String(body.username ?? "").trim();

    if (!username) {
      return NextResponse.json(
        { error: "Enter your Telegram username." },
        { status: 400 },
      );
    }

    const { token, expiresAt } = await createOtpRequest(username);

    return NextResponse.json({ token, expiresAt });
  } catch (error) {
    if (error instanceof TelegramAuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Telegram OTP request failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to send the login code",
      },
      { status: 500 },
    );
  }
}
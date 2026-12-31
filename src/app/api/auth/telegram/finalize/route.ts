import { NextResponse } from "next/server";
import {
  finalizeTelegramOtp,
  TelegramAuthError,
} from "@/lib/server/telegramAuth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      token?: string;
      userId?: string;
    };
    const token = String(body.token ?? "").trim();
    const userId = String(body.userId ?? "").trim();

    if (!token || !userId) {
      return NextResponse.json(
        { error: "Login token and account are required." },
        { status: 400 },
      );
    }

    const customToken = await finalizeTelegramOtp(token, userId);

    return NextResponse.json({ customToken });
  } catch (error) {
    if (error instanceof TelegramAuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Telegram login finalize failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to complete Telegram login",
      },
      { status: 500 },
    );
  }
}
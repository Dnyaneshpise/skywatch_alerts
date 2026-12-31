import { NextResponse } from "next/server";
import {
  TelegramAuthError,
  verifyTelegramOtp,
} from "@/lib/server/telegramAuth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      token?: string;
      otp?: string;
    };
    const token = String(body.token ?? "").trim();
    const otp = String(body.otp ?? "").trim();

    if (!token || !otp) {
      return NextResponse.json(
        { error: "Login token and code are required." },
        { status: 400 },
      );
    }

    const accounts = await verifyTelegramOtp(token, otp);

    if (accounts.length === 0) {
      return NextResponse.json(
        { error: "No linked accounts were found for this code." },
        { status: 404 },
      );
    }

    // Only expose enough detail for the account-chooser UI.
    return NextResponse.json({
      accounts: accounts.map((account) => ({
        userId: account.userId,
        email: account.email ?? "",
        displayName: account.displayName ?? "",
      })),
    });
  } catch (error) {
    if (error instanceof TelegramAuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error("Telegram OTP verification failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to verify the login code",
      },
      { status: 500 },
    );
  }
}
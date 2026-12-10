import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { IS_STAKING_CONFIGURED } from "@/lib/config";
import { getClientIp, rateLimit } from "@/lib/server/rate-limit";
import { getStakingHoldings } from "@/lib/server/staking-holdings";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_BODY", message: "Expected a JSON body." },
      { status: 400 },
    );
  }

  const address =
    typeof body === "object" && body !== null && "address" in body
      ? body.address
      : undefined;
  if (typeof address !== "string" || !isAddress(address)) {
    return NextResponse.json(
      { error: "INVALID_ADDRESS", message: "Enter a valid EVM address." },
      { status: 400 },
    );
  }

  const clientIp = getClientIp(request);
  const rateLimitResult = rateLimit(
    `staking-holdings:ip:${clientIp}`,
    60,
    60_000,
  );
  if (!rateLimitResult.ok) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: "Too many requests. Try again in a moment.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(
            Math.max(
              1,
              Math.ceil((rateLimitResult.resetAt - Date.now()) / 1_000),
            ),
          ),
        },
      },
    );
  }

  if (!IS_STAKING_CONFIGURED) {
    return NextResponse.json(
      {
        error: "NOT_CONFIGURED",
        message: "The staking contract is not configured yet.",
      },
      { status: 503 },
    );
  }

  const fresh =
    typeof body === "object" &&
    body !== null &&
    (body as { fresh?: unknown }).fresh === true;

  try {
    const holdings = await getStakingHoldings(address, { fresh });
    return NextResponse.json(holdings, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("staking holdings failed", error);
    return NextResponse.json(
      {
        error: "HOLDINGS_FAILED",
        message: "Your NFTs could not be read. Please retry.",
      },
      { status: 503 },
    );
  }
}

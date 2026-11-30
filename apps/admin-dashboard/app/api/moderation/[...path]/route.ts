import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "../../../../lib/admin-session";

const SEGMENT = /^[\w-]+$/;

/** Forwards a moderation action to the API, which checks the session and records it. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  if (path.length !== 3 || !path.every((segment) => SEGMENT.test(segment))) {
    return NextResponse.json({ success: false, message: "Not found." }, { status: 404 });
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SERVER_URI}/admin/moderation/${path.join("/")}`,
      {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: await request.text(),
      },
    );
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json(
      { success: false, message: "Could not reach the server." },
      { status: 502 },
    );
  }
}

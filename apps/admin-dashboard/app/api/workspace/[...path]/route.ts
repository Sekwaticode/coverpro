import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "../../../../lib/admin-session";

const SEGMENT = /^[a-z0-9-]+$/i;

const forward = async (
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) => {
  const { path } = await params;
  if (!path.every((segment) => SEGMENT.test(segment))) {
    return NextResponse.json({ success: false, message: "Not found." }, { status: 404 });
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const body = request.method === "GET" ? undefined : await request.text();
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SERVER_URI}/admin/workspace/${path.join("/")}${request.nextUrl.search}`,
      {
        method: request.method,
        cache: "no-store",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body || undefined,
      },
    );
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json(
      { success: false, message: "Could not reach the server." },
      { status: 502 },
    );
  }
};

export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };

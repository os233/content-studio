import { NextResponse } from "next/server";
import { AppError } from "./errors";

/** 读取 JSON 请求体；解析失败时转换为统一的业务错误。 */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("请求内容不是合法的 JSON");
  }
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[content-studio] unexpected api error:", error);
  return NextResponse.json(
    { error: "服务器开小差了，请稍后重试" },
    { status: 500 },
  );
}

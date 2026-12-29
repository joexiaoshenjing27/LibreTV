import { NextResponse } from 'next/server';

/** 免密码模式：直接放行所有 API 请求 */
export function guardRequest(_req: Request): NextResponse | null {
  return null;
}

export function jsonError(message: string, status: number): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

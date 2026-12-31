// app/api/users/route.ts
import { NextResponse, type NextRequest } from 'next/server';
import { listUsers, toErrorResponse } from '../validation';

export async function GET(request: NextRequest) {
  try {
    const query = Object.fromEntries(request.nextUrl.searchParams);
    return NextResponse.json(await listUsers(query));
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { NECBDbService, DEFAULT_VERSION } from '../../../src/service';

export const runtime = 'edge'; // Neon serverless driver works on the Vercel Edge runtime

// GET /api/necb?version=NECB%202020&category=Office
// GET /api/necb?version=NECB%202020&category=Office&subcategory=Open%20Office
// GET /api/necb?city=Edmonton
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const svc = new NECBDbService(p.get('version') || DEFAULT_VERSION);

  if (p.get('city')) return NextResponse.json(await svc.getClimate(p.get('city')!));
  if (p.get('category') && p.get('subcategory')) {
    return NextResponse.json(await svc.getSpaceType(p.get('category')!, p.get('subcategory')!));
  }
  if (p.get('category')) return NextResponse.json(await svc.subcategories(p.get('category')!));
  return NextResponse.json({ categories: await svc.categories(), cities: await svc.cities() });
}

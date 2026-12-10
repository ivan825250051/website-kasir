import { NextRequest, NextResponse } from 'next/server';
import { AuthController } from '@/controllers/AuthController';
import { MenuController } from '@/controllers/MenuController';
import { PersonController } from '@/controllers/PersonController';
import { StrukController } from '@/controllers/StrukController';
import { SystemController } from '@/controllers/SystemController';
import { VoucherController } from '@/controllers/VoucherController';

export const dynamic = 'force-dynamic';

const authController = new AuthController();
const menuController = new MenuController();
const personController = new PersonController();
const strukController = new StrukController();
const voucherController = new VoucherController();
const systemController = new SystemController();

type RouteContext = { params: Promise<{ slug: string[] }> };

async function dispatch(
  req: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  const { slug } = await context.params;
  const key = `${req.method.toUpperCase()} /${slug.join('/')}`;

  switch (key) {
    case 'POST /auth/login':
      return authController.login(req);
    case 'POST /auth/logout':
      return authController.logout(req);
    case 'POST /auth/register':
      return authController.register(req);
    case 'POST /auth/status':
      return authController.status(req);

    case 'GET /kasir':
      return personController.getKasirList();
    case 'PUT /kasir':
      return personController.saveKasirBatch(req);
    case 'DELETE /kasir':
      return personController.deleteKasir(req);

    case 'GET /members':
      return personController.getMembers(req);
    case 'POST /members':
      return personController.createMember(req);
    case 'PUT /members':
      return personController.saveMembersBatch(req);
    case 'DELETE /members':
      return personController.deleteMember(req);

    case 'GET /menus':
      return menuController.getAll();
    case 'PUT /menus':
      return menuController.saveBatch(req);
    case 'DELETE /menus':
      return menuController.delete(req);

    case 'GET /struk':
      return strukController.getStruk(req);
    case 'POST /struk':
      return strukController.createStruk(req);
    case 'PATCH /struk':
      return strukController.updateStatusAmbil(req);
    case 'DELETE /struk':
      return strukController.deleteStruk(req);

    case 'GET /vouchers':
      return voucherController.getVouchers(req);
    case 'POST /vouchers':
      return voucherController.tukarPoin(req);
    case 'PUT /vouchers':
      return voucherController.saveBatch(req);
    case 'DELETE /vouchers':
      return voucherController.deleteVoucher(req);

    case 'POST /undo':
      return systemController.handleUndo(req);
    case 'GET /tts':
      return systemController.getTtsAudio(req);

    default:
      return NextResponse.json(
        { error: 'Endpoint tidak ditemukan' },
        { status: 404 }
      );
  }
}

export async function GET(req: NextRequest, context: RouteContext) {
  return dispatch(req, context);
}

export async function POST(req: NextRequest, context: RouteContext) {
  return dispatch(req, context);
}

export async function PUT(req: NextRequest, context: RouteContext) {
  return dispatch(req, context);
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return dispatch(req, context);
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return dispatch(req, context);
}

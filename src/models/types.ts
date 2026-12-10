export type UserRole = 'MEMBER' | 'KASIR' | 'PENGELOLA';

export interface MenuDTO {
  id: string;
  nama: string;
  harga: number;
  deskripsi: string;
  statusTersedia: boolean;
  tipe: 'Satuan' | 'Paket';
  kategori: string;
  daftarMenu: string;
}

export interface MemberDTO {
  idPelanggan: string;
  nama: string;
  noMeja: number;
  poin: number;
  akumulasiPoin: number;
}

export interface KasirDTO {
  username: string;
  statusLogin: boolean;
  isPengelola: boolean;
  role: 'KASIR' | 'PENGELOLA';
  sessionToken?: string;
}

export interface VoucherDTO {
  kodeVoucher: string;
  idMenu: string;
  menu: MenuDTO;
  isUsed: boolean;
  idPelanggan: string | null;
  namaPelanggan: string | null;
}

export interface ItemPesananDTO {
  idMenu: string;
  namaMenu: string;
  hargaSatuan: number;
  jumlah: number;
  subtotal: number;
  isGratis: boolean;
}

export interface StrukDTO {
  idTransaksi: string;
  waktu: string;
  usernameKasir: string;
  idPelanggan: string;
  namaPelanggan: string;
  formattedPelanggan: string;
  ringkasanPesanan: string;
  noMeja: number;
  isMember: boolean;
  totalHarga: number;
  poinDidapat: number;
  sudahDiambil: boolean;
  daftarPesanan: ItemPesananDTO[];
}

export type UndoCategory = 'MENU' | 'MEMBER' | 'KASIR' | 'VOUCHER' | 'TRANSAKSI';

export interface RecordBackupItemRow {
  idItem: number;
  idTransaksi: string;
  idMenu: string;
  namaMenu: string;
  hargaSatuan: number;
  jumlah: number;
  subtotal: number;
}

export interface RecordBackupDTO {
  category: UndoCategory;
  key: string;
  existedInDb: boolean;

  menuNama?: string;
  menuHarga?: number;
  menuDeskripsi?: string;
  menuStatus?: boolean;
  menuSatuanKategori?: string | null;
  menuPaketDaftar?: string | null;

  mbrNama?: string;
  mbrPassword?: string;
  mbrMeja?: number;
  mbrPoin?: number;
  mbrAkumulasi?: number;

  ksrPassword?: string;
  ksrStatusLogin?: boolean;
  ksrIsPengelola?: boolean;

  vcrIdMenu?: string;
  vcrIsUsed?: boolean;
  vcrIdPelanggan?: string | null;

  strWaktu?: string | null;
  strKasir?: string;
  strIdPelanggan?: string | null;
  strNamaPelanggan?: string;
  strNoMeja?: number;
  strIsMember?: boolean;
  strTotalHarga?: number;
  strPoinDidapat?: number;
  strSudahDiambil?: boolean;
  strItems?: RecordBackupItemRow[];
}

export interface SessionState {
  role: UserRole;
  member: MemberDTO | null;
  kasir: KasirDTO | null;
}

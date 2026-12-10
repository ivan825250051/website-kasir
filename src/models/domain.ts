import type {
  ItemPesananDTO,
  KasirDTO,
  MemberDTO,
  MenuDTO,
  StrukDTO,
  VoucherDTO,
} from './types';

export interface LoginCapable {
  setPassword(password: string): void;
  setStatusLogin(statusLogin: boolean): void;
  getPassword(): string;
  prosesLogin(): boolean;
  getStatusLogin(): boolean;
}

export abstract class Person {
  private password: string;

  protected constructor(password = '') {
    this.password = password ?? '';
  }

  public getPassword(): string {
    return this.password;
  }

  public setPassword(password: string): void {
    this.password = password ?? '';
  }

  public abstract getIdentifier(): string;
  public abstract getDisplayName(): string;
  public abstract getRole(): string;
}

export class Kasir extends Person implements LoginCapable {
  private username: string;
  private statusLogin: boolean;
  private isPengelola: boolean;

  constructor(
    username = '',
    password = '',
    statusLogin = false,
    isPengelola = false
  ) {
    super(password);
    this.username = username;
    this.statusLogin = statusLogin;
    this.isPengelola = isPengelola;
  }

  public setUsername(username: string): void {
    this.username = username;
  }

  public getUsername(): string {
    return this.username;
  }

  public setPengelola(isPengelola: boolean): void {
    this.isPengelola = isPengelola;
  }

  public getIsPengelola(): boolean {
    return this.isPengelola;
  }

  public getIdentifier(): string {
    return this.username;
  }

  public getDisplayName(): string {
    return this.username;
  }

  public getRole(): 'KASIR' | 'PENGELOLA' {
    return this.isPengelola ? 'PENGELOLA' : 'KASIR';
  }

  public prosesLogin(): boolean {
    this.statusLogin = true;
    return true;
  }

  public setStatusLogin(statusLogin: boolean): void {
    this.statusLogin = statusLogin;
  }

  public getStatusLogin(): boolean {
    return this.statusLogin;
  }

  public toDTO(): KasirDTO {
    return {
      username: this.username,
      statusLogin: this.statusLogin,
      isPengelola: this.isPengelola,
      role: this.getRole(),
    };
  }
}

export class Pelanggan extends Person implements LoginCapable {
  private idPelanggan: string;
  private nama: string;
  private noMeja: number;
  private poin: number;
  private akumulasiPoin: number;
  private statusLogin: boolean;

  constructor(
    idPelanggan = '-',
    nama = '',
    password = '',
    noMeja = 0,
    poin = 0,
    akumulasiPoin = 0
  ) {
    super(password);
    this.idPelanggan = idPelanggan;
    this.nama = nama;
    this.noMeja = noMeja;
    this.poin = poin;
    this.akumulasiPoin = akumulasiPoin;
    this.statusLogin = false;
  }

  public isMember(): boolean {
    return (
      Boolean(this.idPelanggan) &&
      this.idPelanggan.trim().length > 0 &&
      this.idPelanggan.trim() !== '-'
    );
  }

  public tambahPoin(poinTambahan: number): void {
    if (poinTambahan > 0) {
      this.poin += poinTambahan;
      this.akumulasiPoin += poinTambahan;
    }
  }

  public getFormattedPelanggan(): string {
    const displayNama =
      this.nama && this.nama.trim().length > 0 ? this.nama : 'Pelanggan Umum';
    if (this.noMeja > 0) {
      return `${displayNama} (Meja ${this.noMeja})`;
    }
    return `${displayNama} (Takeaway)`;
  }

  public setIdPelanggan(idPelanggan: string): void {
    this.idPelanggan = idPelanggan;
  }

  public setNama(nama: string): void {
    this.nama = nama;
  }

  public setNoMeja(noMeja: number): void {
    this.noMeja = noMeja;
  }

  public setPoin(poin: number): void {
    this.poin = poin;
  }

  public setAkumulasiPoin(akumulasiPoin: number): void {
    this.akumulasiPoin = akumulasiPoin;
  }

  public getIdPelanggan(): string {
    return this.idPelanggan;
  }

  public getNama(): string {
    return this.nama;
  }

  public getNoMeja(): number {
    return this.noMeja;
  }

  public getPoin(): number {
    return this.poin;
  }

  public getAkumulasiPoin(): number {
    return this.akumulasiPoin;
  }

  public getIdentifier(): string {
    return this.idPelanggan;
  }

  public getDisplayName(): string {
    return this.nama;
  }

  public getRole(): string {
    return this.isMember() ? 'MEMBER' : 'NON_MEMBER';
  }

  public prosesLogin(): boolean {
    this.statusLogin = true;
    return true;
  }

  public setStatusLogin(statusLogin: boolean): void {
    this.statusLogin = statusLogin;
  }

  public getStatusLogin(): boolean {
    return this.statusLogin;
  }

  public toDTO(): MemberDTO {
    return {
      idPelanggan: this.idPelanggan,
      nama: this.nama,
      noMeja: this.noMeja,
      poin: this.poin,
      akumulasiPoin: this.akumulasiPoin,
    };
  }
}

export abstract class Menu {
  private id: string;
  private nama: string;
  private harga: number;
  private deskripsi: string;
  private statusTersedia: boolean;

  protected constructor(
    id = '',
    nama = '',
    harga = 0,
    deskripsi = '',
    statusTersedia = true
  ) {
    this.id = id;
    this.nama = nama;
    this.harga = harga;
    this.deskripsi = deskripsi;
    this.statusTersedia = statusTersedia;
  }

  public setId(id: string): void {
    this.id = id;
  }
  public setNama(nama: string): void {
    this.nama = nama;
  }
  public setHarga(harga: number): void {
    this.harga = harga;
  }
  public setDeskripsi(deskripsi: string): void {
    this.deskripsi = deskripsi;
  }
  public setStatusTersedia(statusTersedia: boolean): void {
    this.statusTersedia = statusTersedia;
  }

  public getId(): string {
    return this.id;
  }
  public getNama(): string {
    return this.nama;
  }
  public getHarga(): number {
    return this.harga;
  }
  public getDeskripsi(): string {
    return this.deskripsi;
  }
  public getStatus(): boolean {
    return this.statusTersedia;
  }

  public isPaket(): boolean {
    return false;
  }

  public abstract getInfoSpesifik(): string;
  public abstract getTipeMenu(): 'Satuan' | 'Paket';
  public abstract getKodePrefix(): string;
  public abstract getSpesifikValue(): string;
  public abstract formatSpesifikDisplay(
    satuanNameMap?: Map<string, string>
  ): string;
  public abstract isSpesifikChanged(
    originalSpesifik?: string | null
  ): boolean;

  public toString(): string {
    return `${this.id} - ${this.nama} (Rp${Math.round(this.harga).toLocaleString('id-ID')})`;
  }

  public abstract toDTO(): MenuDTO;
}

export class MenuSatuan extends Menu {
  private kategori: string;

  constructor(
    id = '',
    nama = '',
    harga = 0,
    deskripsi = '',
    kategori = '',
    statusTersedia = true
  ) {
    super(id, nama, harga, deskripsi, statusTersedia);
    this.kategori = kategori;
  }

  public getKategori(): string {
    return this.kategori;
  }

  public setKategori(kategori: string): void {
    this.kategori = kategori;
  }

  public getInfoSpesifik(): string {
    return `Kategori: ${this.kategori}`;
  }

  public getTipeMenu(): 'Satuan' {
    return 'Satuan';
  }

  public getKodePrefix(): string {
    return 'M';
  }

  public getSpesifikValue(): string {
    return this.kategori ?? '';
  }

  public formatSpesifikDisplay(): string {
    return this.kategori ? this.kategori : '-';
  }

  public isSpesifikChanged(originalSpesifik?: string | null): boolean {
    const prev = originalSpesifik ?? '';
    return this.getSpesifikValue() !== prev;
  }

  public toDTO(): MenuDTO {
    return {
      id: this.getId(),
      nama: this.getNama(),
      harga: this.getHarga(),
      deskripsi: this.getDeskripsi(),
      statusTersedia: this.getStatus(),
      tipe: 'Satuan',
      kategori: this.kategori ?? '',
      daftarMenu: '',
    };
  }
}

export class MenuPaket extends Menu {
  private daftarMenu: string;

  constructor(
    id = '',
    nama = '',
    harga = 0,
    deskripsi = '',
    daftarMenu = '',
    statusTersedia = true
  ) {
    super(id, nama, harga, deskripsi, statusTersedia);
    this.daftarMenu = daftarMenu;
  }

  public getDaftarMenu(): string {
    return this.daftarMenu;
  }

  public setDaftarMenu(daftarMenu: string): void {
    this.daftarMenu = daftarMenu;
  }

  public isPaket(): boolean {
    return true;
  }

  public getInfoSpesifik(): string {
    return `Isi Paket: ${this.daftarMenu}`;
  }

  public getTipeMenu(): 'Paket' {
    return 'Paket';
  }

  public getKodePrefix(): string {
    return 'P';
  }

  public getSpesifikValue(): string {
    return this.daftarMenu ?? '';
  }

  public formatSpesifikDisplay(satuanNameMap?: Map<string, string>): string {
    if (!this.daftarMenu || !this.daftarMenu.trim()) {
      return '-';
    }
    const parts: string[] = [];
    for (const code of this.daftarMenu.split(/[;,]/)) {
      const trimmed = code.trim().toUpperCase();
      if (trimmed) {
        const mName = satuanNameMap ? satuanNameMap.get(trimmed) ?? trimmed : trimmed;
        parts.push(`• ${mName}`);
      }
    }
    return parts.length > 0 ? parts.join('\n') : '-';
  }

  public isSpesifikChanged(originalSpesifik?: string | null): boolean {
    const prev = originalSpesifik ?? '';
    return this.getSpesifikValue().toLowerCase() !== prev.toLowerCase();
  }

  public toDTO(): MenuDTO {
    return {
      id: this.getId(),
      nama: this.getNama(),
      harga: this.getHarga(),
      deskripsi: this.getDeskripsi(),
      statusTersedia: this.getStatus(),
      tipe: 'Paket',
      kategori: '',
      daftarMenu: this.daftarMenu ?? '',
    };
  }
}

export class ItemPesanan {
  private menu: Menu;
  private jumlah: number;
  private subtotal: number;

  constructor(menu: Menu, jumlah: number) {
    this.menu = menu;
    this.jumlah = jumlah;
    this.subtotal = menu ? menu.getHarga() * jumlah : 0;
  }

  public getMenu(): Menu {
    return this.menu;
  }

  public getNamaMenu(): string {
    return this.menu && this.menu.getNama() ? this.menu.getNama() : 'Item Menu';
  }

  public getHargaSatuan(): number {
    return this.menu ? this.menu.getHarga() : 0;
  }

  public getJumlah(): number {
    return this.jumlah;
  }

  public getSubtotal(): number {
    return this.subtotal;
  }

  public isGratis(): boolean {
    return (
      Math.round(this.subtotal) === 0 ||
      this.getNamaMenu().toLowerCase().includes('voucher')
    );
  }

  public toDTO(): ItemPesananDTO {
    return {
      idMenu: this.menu ? this.menu.getId() : '',
      namaMenu: this.getNamaMenu(),
      hargaSatuan: this.getHargaSatuan(),
      jumlah: this.jumlah,
      subtotal: this.subtotal,
      isGratis: this.isGratis(),
    };
  }
}

export class Voucher {
  private kodeVoucher: string;
  private menu: Menu;
  private isUsed: boolean;
  private pelanggan: Pelanggan | null;

  constructor(
    kodeVoucher: string,
    menu: Menu,
    isUsed = false,
    pelanggan: Pelanggan | null = null
  ) {
    this.kodeVoucher = kodeVoucher;
    this.menu = menu;
    this.isUsed = isUsed;
    this.pelanggan = pelanggan;
  }

  public pakaiVoucher(): void {
    this.isUsed = true;
  }

  public isAvailable(): boolean {
    return !this.isUsed;
  }

  public getKodeVoucher(): string {
    return this.kodeVoucher;
  }

  public getMenu(): Menu {
    return this.menu;
  }

  public getIsUsed(): boolean {
    return this.isUsed;
  }

  public getPelanggan(): Pelanggan | null {
    return this.pelanggan;
  }

  public getIdPelanggan(): string | null {
    return this.pelanggan ? this.pelanggan.getIdPelanggan() : null;
  }

  public getNamaMenu(): string {
    return this.menu ? this.menu.getNama() : '-';
  }

  public toDTO(): VoucherDTO {
    return {
      kodeVoucher: this.kodeVoucher,
      idMenu: this.menu.getId(),
      menu: this.menu.toDTO(),
      isUsed: this.isUsed,
      idPelanggan: this.getIdPelanggan(),
      namaPelanggan: this.pelanggan ? this.pelanggan.getNama() : null,
    };
  }
}

export class Struk {
  private idTransaksi: string;
  private waktu: string;
  private kasir: Kasir;
  private pelanggan: Pelanggan;
  private daftarPesanan: ItemPesanan[];
  private totalHarga = 0;
  private poinDidapat = 0;
  private sudahDiambil = false;
  private poinDiterapkan = false;

  constructor(
    kasir: Kasir,
    pelanggan: Pelanggan,
    daftarPesanan: ItemPesanan[],
    existing?: {
      idTransaksi: string;
      waktu: string;
      totalHarga: number;
      poinDidapat: number;
      sudahDiambil?: boolean;
    },
    customIdTransaksi?: string
  ) {
    this.kasir = kasir;
    this.pelanggan = pelanggan;
    this.daftarPesanan = [...(daftarPesanan ?? [])];

    if (existing) {
      this.idTransaksi = existing.idTransaksi;
      this.waktu = existing.waktu;
      this.totalHarga = existing.totalHarga;
      this.poinDidapat = existing.poinDidapat;
      this.sudahDiambil = Boolean(existing.sudahDiambil);
      this.poinDiterapkan = true;
    } else {
      this.idTransaksi = customIdTransaksi || `TRX-${Date.now()}`;
      this.waktu = formatLocalDateTime(new Date());
      this.sudahDiambil = false;
      this.poinDiterapkan = false;
      this.calculateTotal();
      this.calculatePoints();
    }
  }

  private calculateTotal(): void {
    this.totalHarga = 0;
    for (const item of this.daftarPesanan) {
      if (item) {
        this.totalHarga += item.getSubtotal();
      }
    }
  }

  private calculatePoints(): void {
    if (this.isPelangganMember() && this.totalHarga > 0) {
      this.poinDidapat = Math.floor(this.totalHarga / 1000);
    } else {
      this.poinDidapat = 0;
    }
  }

  public terapkanPoinKePelanggan(): void {
    if (!this.poinDiterapkan && this.isPelangganMember() && this.poinDidapat > 0) {
      this.pelanggan.tambahPoin(this.poinDidapat);
      this.poinDiterapkan = true;
    }
  }

  public setSudahDiambil(sudahDiambil: boolean): void {
    this.sudahDiambil = sudahDiambil;
  }

  public isPelangganMember(): boolean {
    return Boolean(this.pelanggan && this.pelanggan.isMember());
  }

  public getNamaKasir(): string {
    return this.kasir && this.kasir.getUsername() ? this.kasir.getUsername() : '-';
  }

  public getFormattedPelanggan(): string {
    return this.pelanggan
      ? this.pelanggan.getFormattedPelanggan()
      : 'Pelanggan Umum (Takeaway)';
  }

  public getRingkasanPesanan(): string {
    if (!this.daftarPesanan || this.daftarPesanan.length === 0) {
      return '-';
    }
    return this.daftarPesanan
      .map((item) => `${item.getNamaMenu()} x${item.getJumlah()}`)
      .join(', ');
  }

  public getIdTransaksi(): string {
    return this.idTransaksi;
  }
  public getWaktu(): string {
    return this.waktu;
  }
  public getKasir(): Kasir {
    return this.kasir;
  }
  public getPelanggan(): Pelanggan {
    return this.pelanggan;
  }
  public getDaftarPesanan(): ItemPesanan[] {
    return this.daftarPesanan;
  }
  public getTotalHarga(): number {
    return this.totalHarga;
  }
  public getPoinDidapat(): number {
    return this.poinDidapat;
  }
  public isSudahDiambil(): boolean {
    return this.sudahDiambil;
  }

  public toDTO(): StrukDTO {
    return {
      idTransaksi: this.idTransaksi,
      waktu: this.waktu,
      usernameKasir: this.getNamaKasir(),
      idPelanggan: this.isPelangganMember() ? this.pelanggan.getIdPelanggan() : '-',
      namaPelanggan: this.pelanggan ? this.pelanggan.getNama() : 'Pelanggan Umum',
      formattedPelanggan: this.getFormattedPelanggan(),
      ringkasanPesanan: this.getRingkasanPesanan(),
      noMeja: this.pelanggan ? this.pelanggan.getNoMeja() : 0,
      isMember: this.isPelangganMember(),
      totalHarga: this.totalHarga,
      poinDidapat: this.poinDidapat,
      sudahDiambil: this.sudahDiambil,
      daftarPesanan: this.daftarPesanan.map((i) => i.toDTO()),
    };
  }
}

export function formatLocalDateTime(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
      date.getSeconds()
    )}`;
  }
}

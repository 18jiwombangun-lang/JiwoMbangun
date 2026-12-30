import { useState, type FormEvent } from 'react';
import { ClipboardList, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import {
  loadDevelopmentPrograms,
  loadStrukturMembers,
  saveDevelopmentPrograms,
  saveStrukturMembers,
} from '../lib/rwSectionsStore';
import type { AuthUser, DevelopmentProgramItem, ProgramStatus, StrukturMember } from '../types';

interface StrukturSectionProps {
  user: AuthUser | null;
}

export function StrukturPembangunanSection({ user }: StrukturSectionProps) {
  const isAdminRw = user?.role === 'admin_rw';
  const [members, setMembers] = useState<StrukturMember[]>(() => loadStrukturMembers());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StrukturMember | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [unit, setUnit] = useState('');
  const [responsibility, setResponsibility] = useState('');
  const [order, setOrder] = useState('1');

  const openAdd = () => {
    setEditing(null);
    setName('');
    setRole('');
    setUnit('Seksi Pembangunan RW 18');
    setResponsibility('');
    setOrder(String(members.length + 1));
    setModalOpen(true);
  };

  const openEdit = (item: StrukturMember) => {
    setEditing(item);
    setName(item.name);
    setRole(item.role);
    setUnit(item.unit);
    setResponsibility(item.responsibility);
    setOrder(String(item.order));
    setModalOpen(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const cleanOrder = Math.max(1, Number(order) || 1);
    const nextItem: StrukturMember = {
      id: editing?.id || `str-${Date.now()}`,
      name: name.trim(),
      role: role.trim(),
      unit: unit.trim(),
      responsibility: responsibility.trim(),
      order: cleanOrder,
    };
    const nextList = editing
      ? members.map((m) => (m.id === editing.id ? nextItem : m))
      : [...members, nextItem];
    nextList.sort((a, b) => a.order - b.order);
    setMembers(nextList);
    saveStrukturMembers(nextList);
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    const nextList = members.filter((m) => m.id !== id);
    setMembers(nextList);
    saveStrukturMembers(nextList);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6 mb-8">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-[#9E7812] uppercase mb-2">
            Kelembagaan RW 18 SEJIWO
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2A56] tracking-tight">
            Struktur Seksi Pembangunan
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl">
            Susunan pengurus dan pembagian tugas Seksi Pembangunan RW 18 Perum BTU Blok GA,
            Kelurahan Madyopuro, Kecamatan Kedungkandang, Kota Malang.
          </p>
        </div>
        {isAdminRw && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Pengurus
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {members.map((member) => (
          <article
            key={member.id}
            className="border border-slate-200 rounded-lg bg-white p-6 flex flex-col justify-between hover:border-[#0F2A56]/40 transition-colors"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="w-10 h-10 rounded bg-[#0F2A56]/10 text-[#0F2A56] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <span className="text-xs font-mono font-semibold text-slate-400">
                  #{String(member.order).padStart(2, '0')}
                </span>
              </div>
              <div className="text-xs font-semibold text-[#9E7812] uppercase tracking-wide">
                {member.role}
              </div>
              <h2 className="font-serif text-lg font-bold text-[#0F2A56] mt-1">
                {member.name}
              </h2>
              <div className="text-xs text-slate-500 mt-0.5">{member.unit}</div>
              <p className="text-sm text-slate-600 leading-relaxed mt-3">
                {member.responsibility}
              </p>
            </div>

            {isAdminRw && (
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(member)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(member.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-lg rounded-lg border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0F2A56] text-white">
              <h2 className="text-base font-semibold">
                {editing ? 'Edit Pengurus' : 'Tambah Pengurus Seksi Pembangunan'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama / Sebutan
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Bpk. Ahmad Santoso"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Urutan
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={order}
                    onChange={(e) => setOrder(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan</label>
                <input
                  type="text"
                  required
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Contoh: Ketua Seksi Pembangunan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unit / Wilayah
                </label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Contoh: Seksi Pembangunan RW 18"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tugas Pokok & Tanggung Jawab
                </label>
                <textarea
                  rows={3}
                  required
                  value={responsibility}
                  onChange={(e) => setResponsibility(e.target.value)}
                  placeholder="Jelaskan tugas utama..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

interface ProgramSectionProps {
  user: AuthUser | null;
}

const STATUS_STYLE: Record<ProgramStatus, string> = {
  Rencana: 'bg-amber-50 text-amber-800 border-amber-200',
  Berjalan: 'bg-blue-50 text-blue-800 border-blue-200',
  Selesai: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export function ProgramPembangunanSection({ user }: ProgramSectionProps) {
  const isAdminRw = user?.role === 'admin_rw';
  const [programs, setPrograms] = useState<DevelopmentProgramItem[]>(() =>
    loadDevelopmentPrograms(),
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DevelopmentProgramItem | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Infrastruktur Jalan');
  const [targetYear, setTargetYear] = useState('2027');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [status, setStatus] = useState<ProgramStatus>('Rencana');
  const [description, setDescription] = useState('');

  const totalBudget = programs.reduce((acc, p) => acc + (p.estimatedBudget || 0), 0);

  const openAdd = () => {
    setEditing(null);
    setCode(`PRG-${String(programs.length + 1).padStart(2, '0')}`);
    setTitle('');
    setCategory('Infrastruktur Jalan');
    setTargetYear('2027');
    setLocation('Perum BTU Blok GA');
    setBudget('');
    setStatus('Rencana');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (item: DevelopmentProgramItem) => {
    setEditing(item);
    setCode(item.code);
    setTitle(item.title);
    setCategory(item.category);
    setTargetYear(item.targetYear);
    setLocation(item.location);
    setBudget(item.estimatedBudget ? String(item.estimatedBudget) : '');
    setStatus(item.status);
    setDescription(item.description);
    setModalOpen(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const numericBudget = Math.max(0, Math.round(Number(budget.replace(/[^\d]/g, '')) || 0));
    const nextItem: DevelopmentProgramItem = {
      id: editing?.id || `prg-${Date.now()}`,
      code: code.trim() || `PRG-${String(programs.length + 1).padStart(2, '0')}`,
      title: title.trim(),
      category: category.trim(),
      targetYear: targetYear.trim(),
      location: location.trim(),
      estimatedBudget: numericBudget,
      status,
      description: description.trim(),
    };
    const nextList = editing
      ? programs.map((p) => (p.id === editing.id ? nextItem : p))
      : [...programs, nextItem];
    setPrograms(nextList);
    saveDevelopmentPrograms(nextList);
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    const nextList = programs.filter((p) => p.id !== id);
    setPrograms(nextList);
    saveDevelopmentPrograms(nextList);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6 mb-8">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-[#9E7812] uppercase mb-2">
            Rencana Kerja RW 18 SEJIWO
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2A56] tracking-tight">
            Program Pembangunan Periode 2027-2023
          </h1>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl">
            Daftar rencana prioritas pembangunan fisik, sarana lingkungan, keamanan, dan ekonomi
            produktif RW 18 Perum BTU Blok GA, Kelurahan Madyopuro, Kecamatan Kedungkandang, Kota
            Malang.
          </p>
        </div>
        {isAdminRw && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Program
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="p-5 rounded-lg border border-slate-200 bg-slate-50">
          <div className="text-xs font-medium text-slate-500">Total Program</div>
          <div className="text-2xl font-bold text-[#0F2A56] tabular-nums mt-1">
            {programs.length} Kegiatan
          </div>
        </div>
        <div className="p-5 rounded-lg border border-slate-200 bg-slate-50">
          <div className="text-xs font-medium text-slate-500">Estimasi Anggaran Total</div>
          <div className="text-2xl font-bold text-[#0F2A56] tabular-nums mt-1">
            {formatRupiah(totalBudget)}
          </div>
        </div>
        <div className="p-5 rounded-lg border border-slate-200 bg-slate-50">
          <div className="text-xs font-medium text-slate-500">Status Pelaksanaan</div>
          <div className="text-sm font-semibold text-slate-800 mt-2">
            {programs.filter((p) => p.status === 'Selesai').length} Selesai ·{' '}
            {programs.filter((p) => p.status === 'Berjalan').length} Berjalan ·{' '}
            {programs.filter((p) => p.status === 'Rencana').length} Rencana
          </div>
        </div>
      </div>

      {/* Programs List */}
      <div className="space-y-4">
        {programs.map((item) => (
          <article
            key={item.id}
            className="border border-slate-200 rounded-lg bg-white p-6 flex flex-col md:flex-row md:items-start justify-between gap-4"
          >
            <div className="flex items-start gap-4 min-w-0 flex-1">
              <div className="w-10 h-10 rounded bg-[#0F2A56]/10 text-[#0F2A56] flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                  <span className="font-mono font-semibold text-slate-500">{item.code}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-semibold text-[#9E7812]">{item.category}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-600">Target {item.targetYear}</span>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${STATUS_STYLE[item.status]}`}
                  >
                    {item.status}
                  </span>
                </div>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0F2A56]">
                  {item.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed mt-1.5">{item.description}</p>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
                  <span>Lokasi: {item.location}</span>
                  <span className="font-semibold text-[#0F2A56] tabular-nums">
                    Estimasi Anggaran: {formatRupiah(item.estimatedBudget)}
                  </span>
                </div>
              </div>
            </div>

            {isAdminRw && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg border border-slate-200 shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0F2A56] text-white">
              <h2 className="text-base font-semibold">
                {editing ? 'Edit Program Pembangunan' : 'Tambah Program Pembangunan'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProgramStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  >
                    <option value="Rencana">Rencana</option>
                    <option value="Berjalan">Berjalan</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Program
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Tahun
                  </label>
                  <input
                    type="text"
                    required
                    value={targetYear}
                    onChange={(e) => setTargetYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi</label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Estimasi Anggaran (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="Kosongkan jika belum ditetapkan"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Uraian Singkat Program
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ImagePlus,
  MapPin,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { extractYouTubeEmbedUrl, formatDateIndo, isSafeMediaUrl } from '../lib/format';
import type { AuthUser, Publication, PublicationCategory } from '../types';
import { SafeImage } from './SafeImage';

interface PublicationsSectionProps {
  publications: Publication[];
  user: AuthUser | null;
  token: string | null;
  isHomePreview?: boolean;
  onSeeAll?: () => void;
  onUpdated: (next: Publication[]) => void;
}

const CATEGORIES: PublicationCategory[] = [
  'Infrastruktur',
  'Lingkungan',
  'Balai Warga',
  'Gotong Royong',
  'Pengumuman',
];

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pengolahan gambar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function PublicationsSection({
  publications,
  user,
  token,
  isHomePreview = false,
  onSeeAll,
  onUpdated,
}: PublicationsSectionProps) {
  const isAdminRw = user?.role === 'admin_rw' && Boolean(token);
  const [filterCat, setFilterCat] = useState<'Semua' | PublicationCategory>('Semua');
  const [activeArticle, setActiveArticle] = useState<Publication | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PublicationCategory>('Infrastruktur');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('Perum BTU Blok GA, RW 18');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    if (filterCat === 'Semua') return publications;
    return publications.filter((p) => p.category === filterCat);
  }, [publications, filterCat]);

  const featured = useMemo(
    () => publications.find((p) => p.isFeatured) || publications[0] || null,
    [publications],
  );

  const displayList = useMemo(() => {
    if (isHomePreview) {
      return publications.filter((p) => p.id !== featured?.id).slice(0, 3);
    }
    return filtered;
  }, [isHomePreview, publications, filtered, featured]);

  const openCreateModal = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Infrastruktur');
    setDate(new Date().toISOString().slice(0, 10));
    setLocation('Perum BTU Blok GA, RW 18');
    setSummary('');
    setContent('');
    setPhotos([]);
    setPhotoUrlInput('');
    setYoutubeUrl('');
    setIsFeatured(false);
    setErrorMsg('');
    setEditorOpen(true);
  };

  const openEditModal = (pub: Publication) => {
    setEditingId(pub.id);
    setTitle(pub.title);
    setCategory(pub.category);
    setDate(pub.date);
    setLocation(pub.location || 'Perum BTU Blok GA, RW 18');
    setSummary(pub.summary);
    setContent(pub.content);
    setPhotos(pub.photos.slice(0, 10));
    setPhotoUrlInput('');
    setYoutubeUrl(pub.youtubeUrl || '');
    setIsFeatured(pub.isFeatured);
    setErrorMsg('');
    setEditorOpen(true);
  };

  const openDetailModal = (pub: Publication) => {
    setActiveArticle(pub);
    setActivePhotoIndex(0);
  };

  const handlePhotoFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setErrorMsg('');
    const remaining = 10 - photos.length;
    if (remaining <= 0) {
      setErrorMsg('Maksimal 10 foto per berita kegiatan.');
      e.target.value = '';
      return;
    }

    try {
      const selected = files.slice(0, remaining);
      const encoded = await Promise.all(selected.map(compressImageToDataUrl));
      setPhotos((prev) => [...prev, ...encoded].slice(0, 10));
      if (files.length > remaining) {
        setErrorMsg('Hanya 10 foto pertama yang dapat dilampirkan.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat foto.');
    }
    e.target.value = '';
  };

  const handleAddPhotoUrl = () => {
    const trimmed = photoUrlInput.trim();
    if (!trimmed) return;
    if (photos.length >= 10) {
      setErrorMsg('Maksimal 10 foto per berita kegiatan.');
      return;
    }
    if (!isSafeMediaUrl(trimmed)) {
      setErrorMsg('Gunakan URL gambar http/https yang valid.');
      return;
    }
    setPhotos((prev) => [...prev, trimmed]);
    setPhotoUrlInput('');
    setErrorMsg('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setErrorMsg('');
    setFeedback('');

    try {
      const payload = {
        title: title.trim(),
        category,
        date,
        location: location.trim(),
        summary: summary.trim(),
        content: content.trim(),
        photos: photos.slice(0, 10),
        youtubeUrl: youtubeUrl.trim(),
        isFeatured,
      };

      if (editingId) {
        const res = await api.updatePublication(editingId, payload, token);
        const next = publications.map((p) => {
          if (p.id === res.publication.id) return res.publication;
          return res.publication.isFeatured ? { ...p, isFeatured: false } : p;
        });
        onUpdated(next);
        setFeedback('Publikasi kegiatan berhasil diperbarui.');
        if (activeArticle?.id === res.publication.id) {
          setActiveArticle(res.publication);
        }
      } else {
        const res = await api.createPublication(payload, token);
        const next = [
          res.publication,
          ...publications.map((p) =>
            res.publication.isFeatured ? { ...p, isFeatured: false } : p,
          ),
        ];
        onUpdated(next);
        setFeedback('Publikasi kegiatan baru berhasil diterbitkan.');
      }
      setEditorOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan publikasi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pub: Publication) => {
    if (!token) return;
    setErrorMsg('');
    setFeedback('');
    try {
      await api.deletePublication(pub.id, token);
      onUpdated(publications.filter((p) => p.id !== pub.id));
      if (activeArticle?.id === pub.id) setActiveArticle(null);
      setFeedback(`Publikasi "${pub.title}" berhasil dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus publikasi.');
    }
  };

  const featuredEmbed = featured ? extractYouTubeEmbedUrl(featured.youtubeUrl) : null;

  return (
    <section className={isHomePreview ? 'pt-6 pb-12' : 'py-10'}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 mb-8">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#9E7812] uppercase mb-1">
              Publikasi Pembangunan
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2A56]">
              {isHomePreview ? 'Berita & Dokumentasi Kegiatan Terbaru' : 'Arsip Publikasi Kegiatan RW 18'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {isAdminRw && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tulis Berita
              </button>
            )}
            {isHomePreview && onSeeAll && (
              <button
                type="button"
                onClick={onSeeAll}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2A56] hover:text-[#254B82] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Semua publikasi
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div className="mb-6 p-3.5 rounded bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between gap-4">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback('')} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {errorMsg && !editorOpen && (
          <div className="mb-6 p-3.5 rounded bg-red-50 border border-red-200 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        {/* Filter tabs (archive mode) */}
        {!isHomePreview && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-md w-fit mb-8">
            {(['Semua', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterCat === cat
                    ? 'bg-white text-[#0F2A56] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F2A56]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Home Preview: Featured Story + YouTube + Secondary Grid */}
        {isHomePreview && featured && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-10 items-stretch">
            <article className="lg:col-span-7 border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col">
              <div className="aspect-[16/9] bg-slate-100 relative overflow-hidden">
                <SafeImage
                  src={featured.photos[0] || '/src/assets/images/hero_rw18_community_1798611131577.jpg'}
                  alt={featured.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex flex-col flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                  <span className="font-semibold text-[#0F2A56]">{featured.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateIndo(featured.date)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{featured.photos.length} foto dokumentasi</span>
                </div>
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 mb-2 leading-snug">
                  {featured.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-5 line-clamp-3">
                  {featured.summary}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => openDetailModal(featured)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2A56] hover:text-[#254B82] cursor-pointer"
                  >
                    Baca selengkapnya
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {isAdminRw && (
                    <button
                      type="button"
                      onClick={() => openEditModal(featured)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#0F2A56] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Berita Utama
                    </button>
                  )}
                </div>
              </div>
            </article>

            {/* Video YouTube Highlight */}
            <div className="lg:col-span-5 border border-slate-200 rounded-lg bg-slate-50 p-6 flex flex-col">
              <p className="text-xs font-semibold tracking-wider text-[#9E7812] uppercase mb-1">
                Dokumentasi Video
              </p>
              <h3 className="text-lg font-bold text-[#0F2A56] mb-3">
                Liputan Kegiatan RW 18
              </h3>
              {featuredEmbed ? (
                <div className="aspect-video w-full rounded overflow-hidden border border-slate-200 bg-slate-900">
                  <iframe
                    src={featuredEmbed}
                    title={`Video dokumentasi ${featured.title}`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="aspect-video w-full rounded border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-500 p-4 text-center">
                  <Play className="w-8 h-8 mb-2 text-slate-400" />
                  <span className="text-xs">
                    Admin RW dapat menyematkan link video YouTube pada setiap berita kegiatan.
                  </span>
                </div>
              )}
              <p className="text-xs text-slate-600 leading-relaxed mt-4">
                {featured.location || 'Perum BTU Blok GA, Kelurahan Madyopuro, Kecamatan Kedungkandang'}
                {' · '}Oleh {featured.author}.
              </p>
              <div className="mt-auto pt-4 border-t border-slate-200 text-xs text-slate-600">
                Total {publications.length} publikasi kegiatan pembangunan telah diterbitkan di portal RW 18.
              </div>
            </div>
          </div>
        )}

        {/* Secondary / Archive Cards Grid */}
        {displayList.length === 0 ? (
          <div className="border border-slate-200 rounded-lg p-12 text-center bg-slate-50">
            <p className="text-sm text-slate-600">Belum ada publikasi pada kategori ini.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayList.map((pub) => {
              const hasVideo = Boolean(extractYouTubeEmbedUrl(pub.youtubeUrl));
              return (
                <article
                  key={pub.id}
                  className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col hover:border-slate-300 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => openDetailModal(pub)}
                    className="aspect-[4/3] bg-slate-100 overflow-hidden block w-full text-left cursor-pointer"
                  >
                    <SafeImage
                      src={pub.photos[0] || '/src/assets/images/pub_paving_road_1798611131541.jpg'}
                      alt={pub.title}
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                    />
                  </button>
                  <div className="p-5 flex flex-col flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                      <span className="font-semibold text-[#0F2A56]">{pub.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateIndo(pub.date)}</span>
                      {hasVideo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#9E7812] font-medium">Video YouTube</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-serif text-lg font-bold text-slate-900 leading-snug mb-2 line-clamp-2">
                      {pub.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 mb-4">
                      {pub.summary}
                    </p>
                    <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openDetailModal(pub)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2A56] hover:text-[#254B82] cursor-pointer"
                      >
                        Lihat detail ({pub.photos.length} foto)
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      {isAdminRw && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(pub)}
                            className="p-1.5 text-slate-600 hover:text-[#0F2A56] hover:bg-slate-100 rounded cursor-pointer"
                            aria-label={`Edit ${pub.title}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(pub)}
                            className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded cursor-pointer"
                            aria-label={`Hapus ${pub.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Article Detail Modal (Gallery up to 10 photos + YouTube player) */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-lg shadow-2xl border border-slate-200">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
              <div className="text-xs text-slate-500 flex items-center gap-2 truncate">
                <span className="font-semibold text-[#0F2A56]">{activeArticle.category}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDateIndo(activeArticle.date)}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isAdminRw && (
                  <button
                    type="button"
                    onClick={() => {
                      const pub = activeArticle;
                      setActiveArticle(null);
                      openEditModal(pub);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="w-9 h-9 flex items-center justify-center rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
                  aria-label="Tutup detail berita"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2A56] leading-tight">
                  {activeArticle.title}
                </h2>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-3">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDateIndo(activeArticle.date)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {activeArticle.location || 'Perum BTU Blok GA, RW 18'}
                  </span>
                  <span>Penulis: {activeArticle.author}</span>
                </div>
              </div>

              {/* Photo Gallery Carousel */}
              {activeArticle.photos.length > 0 && (
                <div className="space-y-3">
                  <div className="relative aspect-[16/9] bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
                    <SafeImage
                      src={activeArticle.photos[activePhotoIndex] || activeArticle.photos[0]}
                      alt={`${activeArticle.title} - foto ${activePhotoIndex + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {activeArticle.photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhotoIndex((i) =>
                              i === 0 ? activeArticle.photos.length - 1 : i - 1,
                            )
                          }
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow hover:bg-white cursor-pointer"
                          aria-label="Foto sebelumnya"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActivePhotoIndex((i) =>
                              i === activeArticle.photos.length - 1 ? 0 : i + 1,
                            )
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow hover:bg-white cursor-pointer"
                          aria-label="Foto berikutnya"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>
                  {activeArticle.photos.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {activeArticle.photos.map((photo, idx) => (
                        <button
                          key={`${photo.slice(0, 24)}-${idx}`}
                          type="button"
                          onClick={() => setActivePhotoIndex(idx)}
                          className={`w-20 h-14 rounded overflow-hidden border-2 shrink-0 cursor-pointer ${
                            idx === activePhotoIndex ? 'border-[#0F2A56]' : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                        >
                          <SafeImage
                            src={photo}
                            alt={`Miniatur ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-slate-500">
                    Dokumentasi foto {activePhotoIndex + 1} dari {activeArticle.photos.length} (maksimal 10 foto).
                  </p>
                </div>
              )}

              {/* Article Body */}
              <div className="max-w-prose space-y-4 text-[15px] text-slate-700 leading-relaxed whitespace-pre-line">
                {activeArticle.content}
              </div>

              {/* Embedded YouTube Player */}
              {extractYouTubeEmbedUrl(activeArticle.youtubeUrl) && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <h3 className="text-sm font-semibold text-[#0F2A56]">
                    Video Dokumentasi YouTube
                  </h3>
                  <div className="aspect-video w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
                    <iframe
                      src={extractYouTubeEmbedUrl(activeArticle.youtubeUrl) || ''}
                      title={`Video ${activeArticle.title}`}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin RW Create/Edit Publication Modal */}
      {editorOpen && isAdminRw && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-lg shadow-2xl border border-slate-200">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#0F2A56] text-white">
              <h2 className="text-base font-semibold">
                {editingId ? 'Edit Publikasi Kegiatan' : 'Tulis Berita Kegiatan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded hover:bg-white/10 cursor-pointer"
                aria-label="Tutup editor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-800">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Judul Berita Kegiatan
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Kerja Bakti dan Perbaikan Saluran Air Blok GA"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PublicationCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal Kegiatan</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Lokasi</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Ringkasan Singkat
                </label>
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Ringkasan yang tampil pada halaman depan portal"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Isi Lengkap Berita Kegiatan
                </label>
                <textarea
                  required
                  rows={6}
                  maxLength={10000}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Tuliskan laporan lengkap pelaksanaan kegiatan pembangunan RW 18..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
              </div>

              {/* Photo Uploads (Max 10 photos) */}
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-700">
                    Foto Kegiatan ({photos.length} / 10 foto)
                  </label>
                  <button
                    type="button"
                    disabled={photos.length >= 10}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-[#0F2A56] text-[#0F2A56] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    Unggah Foto
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handlePhotoFiles}
                    className="hidden"
                  />
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="Atau tempel URL foto (https://...)"
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    disabled={photos.length >= 10}
                    className="px-3.5 py-2 text-xs font-semibold rounded bg-slate-100 text-slate-800 hover:bg-slate-200 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    Tambah URL
                  </button>
                </div>

                {photos.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {photos.map((photo, idx) => (
                      <div key={`${idx}-${photo.slice(0, 16)}`} className="relative aspect-square rounded overflow-hidden border border-slate-200 bg-slate-100">
                        <SafeImage src={photo} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                          aria-label={`Hapus foto ${idx + 1}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* YouTube Embed Link */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Link Video YouTube (opsional)
                </label>
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#0F2A56]"
                />
                {youtubeUrl && !extractYouTubeEmbedUrl(youtubeUrl) && (
                  <p className="text-xs text-amber-700 mt-1">
                    Pastikan tautan berasal dari YouTube (youtube.com atau youtu.be).
                  </p>
                )}
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#0F2A56]"
                />
                Jadikan berita utama pada dashboard beranda
              </label>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded bg-[#0F2A56] text-white hover:bg-[#1B365D] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Terbitkan Berita'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

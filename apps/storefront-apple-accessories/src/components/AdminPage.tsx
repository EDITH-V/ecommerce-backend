import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Film,
  Image as ImageIcon,
  Layers,
  PackagePlus,
  Plus,
  Save,
  Settings,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CommerceClient } from '@ecommerce/sdk';
import type { ProductDTO, StorefrontPublicDTO } from '@ecommerce/shared';

interface AdminPageProps {
  sdk: CommerceClient;
  storefront: StorefrontPublicDTO | null;
  products: ProductDTO[];
  onRefreshData: () => Promise<void>;
  onBack: () => void;
}

interface MediaDraft {
  url: string;
  altText: string;
  mediaType: 'image' | 'video';
}

const DEFAULT_CATEGORIES = [
  'MagSafe Cases',
  'Power & Chargers',
  'Cables & Adapters',
  'Audio & AirPods',
  'Watch Bands',
  'iPad & Mac',
  'Screen Protection',
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function AdminPage({
  sdk,
  storefront,
  products,
  onRefreshData,
  onBack,
}: AdminPageProps) {
  const [token, setToken] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Storefront Tagline
  const [tagline, setTagline] = useState(storefront?.storefront.tagline ?? '');

  // Selected product ("new" or product.id)
  const [selectedId, setSelectedId] = useState<string>(products[0]?.id ?? 'new');

  // Product form fields
  const [sku, setSku] = useState('');
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('Apple');
  const [category, setCategory] = useState('MagSafe Cases');
  const [description, setDescription] = useState('');
  const [customizations, setCustomizations] = useState<Array<{ key: string; value: string }>>([
    { key: 'compatibility', value: 'iPhone 16 Pro' },
  ]);

  // Media (max 5 images, max 1 video)
  const [images, setImages] = useState<MediaDraft[]>([]);
  const [video, setVideo] = useState<MediaDraft | null>(null);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');

  // Variant / Stock fields
  const [variantTitle, setVariantTitle] = useState('Standard Edition');
  const [variantPriceInr, setVariantPriceInr] = useState('2999');
  const [variantMrpInr, setVariantMrpInr] = useState('3499');
  const [initialStock, setInitialStock] = useState('20');
  const [stockDeltas, setStockDeltas] = useState<Record<string, string>>({});

  useEffect(() => {
    setTagline(storefront?.storefront.tagline ?? '');
  }, [storefront?.storefront.tagline]);

  // Auto-acquire sandbox admin token for local/dev convenience
  useEffect(() => {
    (async () => {
      try {
        const res = await sdk.getSandboxAdminToken('tenant_admin');
        setToken(res.token);
      } catch {
        // Production mode: operator can paste a JWT manually
      }
    })();
  }, [sdk]);

  // Populate editor when selected product changes
  useEffect(() => {
    if (selectedId === 'new') {
      setSku(`MO-${Math.floor(1000 + Math.random() * 9000)}`);
      setSlug(`apple-accessory-${Date.now().toString().slice(-4)}`);
      setName('');
      setBrand('Apple');
      setCategory('MagSafe Cases');
      setDescription('');
      setCustomizations([{ key: 'compatibility', value: 'iPhone 16 Pro / Mac' }]);
      setImages([]);
      setVideo(null);
      setVariantTitle('Standard Edition');
      setVariantPriceInr('2999');
      setVariantMrpInr('3499');
      setInitialStock('20');
      return;
    }

    const prod = products.find((p) => p.id === selectedId);
    if (!prod) return;
    setSku(prod.sku);
    setSlug(prod.slug);
    setName(prod.name);
    setBrand(prod.brand);
    setCategory(prod.category);
    setDescription(prod.description);
    const attrs = Object.entries(prod.attributes ?? {}).map(([key, value]) => ({
      key,
      value: String(value),
    }));
    setCustomizations(attrs.length > 0 ? attrs : [{ key: 'compatibility', value: 'Apple' }]);
    setImages(
      prod.media
        .filter((m) => m.mediaType !== 'video')
        .slice(0, 5)
        .map((m) => ({ url: m.url, altText: m.altText, mediaType: 'image' }))
    );
    const v = prod.media.find((m) => m.mediaType === 'video');
    setVideo(v ? { url: v.url, altText: v.altText, mediaType: 'video' } : null);
  }, [selectedId, products]);

  async function handleSaveTagline(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setErrorMsg('Admin JWT token required.');
      return;
    }
    try {
      setSaving(true);
      setErrorMsg(null);
      setStatusMsg(null);
      const current = await sdk.getAdminTenantConfig(token);
      const cfg = { ...current.config } as Record<string, Record<string, unknown>>;
      cfg.storefront = { ...(cfg.storefront ?? {}), tagline };
      await sdk.updateAdminTenantConfig(token, cfg);
      await onRefreshData();
      setStatusMsg('Storefront tagline updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update tagline.');
    } finally {
      setSaving(false);
    }
  }

  async function handleImageFiles(files: FileList | null) {
    if (!files) return;
    const remaining = 5 - images.length;
    if (remaining <= 0) {
      setErrorMsg('Maximum 5 images allowed per product.');
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    const converted = await Promise.all(
      picked.map(async (f) => ({
        url: await fileToDataUrl(f),
        altText: name || f.name,
        mediaType: 'image' as const,
      }))
    );
    setImages((prev) => [...prev, ...converted].slice(0, 5));
    setErrorMsg(null);
  }

  function handleAddImageUrl() {
    if (!newImageUrl.trim()) return;
    if (images.length >= 5) {
      setErrorMsg('Maximum 5 images allowed per product.');
      return;
    }
    setImages((prev) => [
      ...prev,
      { url: newImageUrl.trim(), altText: name || 'Product image', mediaType: 'image' },
    ]);
    setNewImageUrl('');
    setErrorMsg(null);
  }

  async function handleVideoFile(files: FileList | null) {
    if (!files || !files[0]) return;
    if (video) {
      setErrorMsg('Maximum 1 video allowed per product. Remove existing video first.');
      return;
    }
    const f = files[0];
    const url = await fileToDataUrl(f);
    setVideo({ url, altText: name || f.name, mediaType: 'video' });
    setErrorMsg(null);
  }

  function handleAddVideoUrl() {
    if (!newVideoUrl.trim()) return;
    if (video) {
      setErrorMsg('Maximum 1 video allowed per product. Remove existing video first.');
      return;
    }
    setVideo({ url: newVideoUrl.trim(), altText: name || 'Product video', mediaType: 'video' });
    setNewVideoUrl('');
    setErrorMsg(null);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setErrorMsg('Admin JWT token required.');
      return;
    }
    try {
      setSaving(true);
      setErrorMsg(null);
      setStatusMsg(null);

      const attributes: Record<string, string> = {};
      for (const c of customizations) {
        if (c.key.trim() && c.value.trim()) {
          attributes[c.key.trim()] = c.value.trim();
        }
      }

      const media: MediaDraft[] = [...images.slice(0, 5), ...(video ? [video] : [])];

      if (selectedId === 'new') {
        const created = await sdk.createAdminProduct(token, {
          sku: sku.trim(),
          slug: slug.trim(),
          name: name.trim(),
          description: description.trim(),
          category: category.trim(),
          brand: brand.trim(),
          attributes,
          media,
          variant: {
            sku: `${sku.trim()}-V1`,
            title: variantTitle.trim(),
            options: attributes,
            priceMinor: Math.round(Number(variantPriceInr) * 100),
            listPriceMinor: variantMrpInr ? Math.round(Number(variantMrpInr) * 100) : null,
            initialStock: Math.max(0, Math.round(Number(initialStock) || 0)),
          },
        });
        await onRefreshData();
        setSelectedId(created.productId);
        setStatusMsg(`Created product "${name}" with ${images.length} image(s).`);
      } else {
        await sdk.updateAdminProduct(token, selectedId, {
          name: name.trim(),
          description: description.trim(),
          category: category.trim(),
          brand: brand.trim(),
          attributes,
          media,
        });
        await onRefreshData();
        setStatusMsg(`Updated "${name}" (media, category & customizations saved).`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAdjustStock(variantId: string, delta: number) {
    if (!token || !delta) return;
    try {
      setSaving(true);
      setErrorMsg(null);
      const res = await sdk.adjustInventory(token, {
        variantId,
        delta,
        reason: 'admin_console_adjustment',
      });
      await onRefreshData();
      setStatusMsg(`Stock updated: ${res.previousOnHand} → ${res.newOnHand} units.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stock adjustment failed.');
    } finally {
      setSaving(false);
    }
  }

  const selectedProduct = products.find((p) => p.id === selectedId);

  return (
    <main className="container">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Storefront
        </button>
        <span className="eyebrow">
          <Settings size={13} className="text-[#c8f542]" /> Metro Objects Admin Console
        </span>
      </div>

      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}
      {errorMsg && <div className="alert alert-error">{errorMsg}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Tagline + Product Picker */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Storefront Tagline Card */}
          <form
            onSubmit={handleSaveTagline}
            className="rounded-3xl border border-white/10 bg-zinc-900/75 p-5 backdrop-blur-xl"
          >
            <h2 className="text-base font-extrabold text-white">Storefront Tagline</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Updates the live tenant config tagline in Cloudflare D1.
            </p>
            <div className="form-field mt-3">
              <label htmlFor="admin-tagline">Tagline</label>
              <input
                id="admin-tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm mt-3 w-full" disabled={saving}>
              <Save size={14} /> Save Tagline
            </button>
          </form>

          {/* Product Selector */}
          <div className="rounded-3xl border border-white/10 bg-zinc-900/75 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-white">Catalog &amp; Stocks</h2>
              <button
                type="button"
                className="btn btn-accent btn-sm"
                onClick={() => setSelectedId('new')}
              >
                <PackagePlus size={14} /> New Product
              </button>
            </div>

            <div className="mt-3 flex max-h-[380px] flex-col gap-2 overflow-y-auto pr-1">
              {products.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    selectedId === p.id
                      ? 'border-[#c8f542] bg-[#c8f542]/10 text-white'
                      : 'border-white/10 bg-black/25 text-zinc-300 hover:border-white/30'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold">{p.name}</div>
                    <div className="text-[11px] text-zinc-400">
                      {p.category} · {p.media.filter((m) => m.mediaType !== 'video').length}/5 img
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 font-semibold">
                    {p.variants.reduce((acc, v) => acc + v.availableToPromise, 0)} qty
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Product Editor, Media (5 img + 1 video), Customizations & Stock */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <form
            onSubmit={handleSaveProduct}
            className="rounded-3xl border border-white/10 bg-zinc-900/75 p-6 backdrop-blur-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
              <h2 className="text-xl font-extrabold text-white">
                {selectedId === 'new' ? 'Add New Apple Accessory' : `Edit: ${name}`}
              </h2>
              <span className="eyebrow">
                <Layers size={13} /> Max 5 Images · Max 1 Video
              </span>
            </div>

            <div className="form-grid">
              {selectedId === 'new' && (
                <>
                  <div className="form-field">
                    <label htmlFor="p-sku">SKU</label>
                    <input
                      id="p-sku"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="p-slug">URL Slug</label>
                    <input
                      id="p-slug"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}

              <div className="form-field full">
                <label htmlFor="p-name">Product Name</label>
                <input
                  id="p-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. MagSafe Titanium Bumper Case"
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="p-category">Category</label>
                <input
                  id="p-category"
                  list="apple-categories"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  required
                />
                <datalist id="apple-categories">
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="form-field">
                <label htmlFor="p-brand">Brand</label>
                <input
                  id="p-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  required
                />
              </div>

              <div className="form-field full">
                <label htmlFor="p-desc">Description</label>
                <textarea
                  id="p-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {selectedId === 'new' && (
                <>
                  <div className="form-field">
                    <label htmlFor="v-title">Default Variant Title</label>
                    <input
                      id="v-title"
                      value={variantTitle}
                      onChange={(e) => setVariantTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="v-stock">Initial Stock</label>
                    <input
                      id="v-stock"
                      type="number"
                      min={0}
                      value={initialStock}
                      onChange={(e) => setInitialStock(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="v-price">Offer Price (₹)</label>
                    <input
                      id="v-price"
                      type="number"
                      min={0}
                      value={variantPriceInr}
                      onChange={(e) => setVariantPriceInr(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="v-mrp">MRP (₹)</label>
                    <input
                      id="v-mrp"
                      type="number"
                      min={0}
                      value={variantMrpInr}
                      onChange={(e) => setVariantMrpInr(e.target.value)}
                    />
                  </div>
                </>
              )}
            </div>

            {/* Customizations (Attributes) */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">
                  Product Customizations / Specs
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setCustomizations((prev) => [...prev, { key: '', value: '' }])}
                >
                  <Plus size={13} /> Add Field
                </button>
              </div>
              <div className="grid gap-2">
                {customizations.map((item, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      className="input"
                      placeholder="Key (e.g. color, wattage)"
                      value={item.key}
                      onChange={(e) =>
                        setCustomizations((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, key: e.target.value } : c))
                        )
                      }
                    />
                    <input
                      className="input"
                      placeholder="Value (e.g. Titanium, 70W)"
                      value={item.value}
                      onChange={(e) =>
                        setCustomizations((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, value: e.target.value } : c))
                        )
                      }
                    />
                    <button
                      type="button"
                      aria-label="Remove customization"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setCustomizations((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Images Upload (Max 5) */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-zinc-400">
                  <ImageIcon size={14} className="text-[#c8f542]" /> Product Images ({images.length}
                  /5 Max)
                </span>
                <label className="btn btn-ghost btn-sm cursor-pointer">
                  <Upload size={13} /> Upload Images
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={images.length >= 5}
                    onChange={(e) => handleImageFiles(e.target.files)}
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  className="input"
                  placeholder="Or paste image URL (https://...)"
                  value={newImageUrl}
                  disabled={images.length >= 5}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={images.length >= 5}
                  onClick={handleAddImageUrl}
                >
                  Add URL
                </button>
              </div>

              {images.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {images.map((img, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square overflow-hidden rounded-xl border border-white/15 bg-black/40"
                    >
                      <img src={img.url} alt={img.altText} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        aria-label={`Remove image ${idx + 1}`}
                        onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/80 text-white hover:text-red-400"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Video Upload (Max 1) */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-zinc-400">
                  <Film size={14} className="text-[#c8f542]" /> Product Video ({video ? 1 : 0}/1 Max)
                </span>
                <label className="btn btn-ghost btn-sm cursor-pointer">
                  <Upload size={13} /> Upload Video
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    disabled={Boolean(video)}
                    onChange={(e) => handleVideoFile(e.target.files)}
                  />
                </label>
              </div>

              {!video ? (
                <div className="flex gap-2">
                  <input
                    className="input"
                    placeholder="Or paste MP4/WebM video URL (https://...)"
                    value={newVideoUrl}
                    onChange={(e) => setNewVideoUrl(e.target.value)}
                  />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleAddVideoUrl}>
                    Add Video
                  </button>
                </div>
              ) : (
                <div className="relative mt-2 overflow-hidden rounded-2xl border border-white/15 bg-black">
                  <video src={video.url} controls className="max-h-52 w-full object-contain" />
                  <button
                    type="button"
                    onClick={() => setVideo(null)}
                    className="btn btn-ghost btn-sm absolute right-2 top-2 bg-black/80"
                  >
                    <Trash2 size={13} /> Remove Video
                  </button>
                </div>
              )}
            </div>

            <button type="submit" className="btn btn-primary mt-6 w-full" disabled={saving}>
              <Save size={15} />{' '}
              {selectedId === 'new' ? 'Create Product' : 'Save Product Changes'}
            </button>
          </form>

          {/* Variant Stock Management */}
          {selectedProduct && (
            <div className="rounded-3xl border border-white/10 bg-zinc-900/75 p-6 backdrop-blur-xl">
              <h3 className="text-base font-extrabold text-white">
                Stock Management — {selectedProduct.name}
              </h3>
              <div className="mt-4 grid gap-3">
                {selectedProduct.variants.map((v) => {
                  const customDelta = Number(stockDeltas[v.id] ?? '5');
                  return (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5"
                    >
                      <div>
                        <div className="text-sm font-bold text-white">{v.title}</div>
                        <div className="text-xs text-zinc-400">
                          SKU {v.sku} · Available: <strong className="text-[#c8f542]">{v.availableToPromise}</strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={saving}
                          onClick={() => handleAdjustStock(v.id, -1)}
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={saving}
                          onClick={() => handleAdjustStock(v.id, 5)}
                        >
                          +5
                        </button>
                        <input
                          type="number"
                          className="input !w-20 !min-h-[36px] !py-1 text-center"
                          value={stockDeltas[v.id] ?? '5'}
                          onChange={(e) =>
                            setStockDeltas((prev) => ({ ...prev, [v.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-accent btn-sm"
                          disabled={saving || !customDelta}
                          onClick={() => handleAdjustStock(v.id, customDelta)}
                        >
                          Adjust
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

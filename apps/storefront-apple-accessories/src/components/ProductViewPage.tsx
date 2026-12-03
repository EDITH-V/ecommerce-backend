import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatMoney, type ProductDTO } from '@ecommerce/shared';

interface ProductViewPageProps {
  product: ProductDTO;
  selectedVariantId?: string;
  onSelectVariant: (variantId: string) => void;
  onAddToBag: (variantId: string) => Promise<void>;
  onBuyNow: (variantId: string) => Promise<void>;
  onBack: () => void;
  addingVariantId: string | null;
}

export function ProductViewPage({
  product,
  selectedVariantId,
  onSelectVariant,
  onAddToBag,
  onBuyNow,
  onBack,
  addingVariantId,
}: ProductViewPageProps) {
  const images = product.media.filter((m) => m.mediaType !== 'video').slice(0, 5);
  const video = product.media.find((m) => m.mediaType === 'video');
  const gallery = [...images, ...(video ? [video] : [])];

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product.id]);

  const variant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  if (!variant) return null;

  const activeMedia = gallery[activeIndex] ?? gallery[0];
  const isAdding = addingVariantId === variant.id;
  const attributeEntries = Object.entries(product.attributes ?? {});
  const optionEntries = Object.entries(variant.options ?? {});

  return (
    <main className="container">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Accessories
        </button>
        <span className="eyebrow">
          {product.brand} · {product.category} · SKU {variant.sku}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: 5-Image + 1-Video Gallery */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-white/15 bg-zinc-900/90 shadow-2xl">
            {activeMedia ? (
              activeMedia.mediaType === 'video' ? (
                <video
                  key={activeMedia.id}
                  src={activeMedia.url}
                  controls
                  playsInline
                  className="h-full w-full object-contain bg-black"
                />
              ) : (
                <img
                  key={activeMedia.id}
                  src={activeMedia.url}
                  alt={activeMedia.altText || product.name}
                  className="h-full w-full object-cover"
                />
              )
            ) : (
              <div className="grid h-full place-items-center text-sm text-zinc-400">
                No media uploaded yet
              </div>
            )}

            {variant.discountPercent > 0 && (
              <span className="discount-badge">{variant.discountPercent}% OFF</span>
            )}

            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous media"
                  onClick={() =>
                    setActiveIndex((prev) => (prev - 1 + gallery.length) % gallery.length)
                  }
                  className="absolute left-3 top-1/2 -translate-y-1/2 grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-zinc-950/75 text-white backdrop-blur hover:border-[#c8f542] hover:text-[#c8f542]"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  aria-label="Next media"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % gallery.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-zinc-950/75 text-white backdrop-blur hover:border-[#c8f542] hover:text-[#c8f542]"
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}

            <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-white/15 bg-zinc-950/80 px-3 py-1 text-xs font-semibold text-zinc-200 backdrop-blur">
              <ImageIcon size={13} /> {images.length}/5 Images
              {video && (
                <>
                  <span className="opacity-40">·</span>
                  <Film size={13} /> 1/1 Video
                </>
              )}
            </div>
          </div>

          {/* Thumbnail Strip */}
          {gallery.length > 0 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {gallery.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`relative h-20 w-24 flex-shrink-0 overflow-hidden rounded-xl border transition ${
                    idx === activeIndex
                      ? 'border-[#c8f542] ring-2 ring-[#c8f542]/40'
                      : 'border-white/15 opacity-70 hover:opacity-100'
                  }`}
                >
                  {m.mediaType === 'video' ? (
                    <div className="grid h-full w-full place-items-center bg-zinc-900 text-xs font-bold text-[#c8f542]">
                      <Film size={20} />
                      <span className="mt-1 text-[10px]">VIDEO</span>
                    </div>
                  ) : (
                    <img
                      src={m.url}
                      alt={m.altText || `${product.name} ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Details, Variants, Customizations & Ordering */}
        <div className="lg:col-span-5 flex flex-col gap-5 rounded-3xl border border-white/10 bg-zinc-900/75 p-6 backdrop-blur-xl">
          <div>
            <div className="eyebrow">
              <Sparkles size={13} className="text-[#c8f542]" /> {product.brand} · {product.category}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {product.name}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">{product.description}</p>
          </div>

          <div className="flex items-baseline gap-3 border-y border-white/10 py-4">
            <span className="text-3xl font-black tracking-tight text-white">
              {formatMoney(variant.priceMinor, variant.currency)}
            </span>
            {variant.listPriceMinor && variant.listPriceMinor > variant.priceMinor && (
              <span className="text-base text-zinc-400 line-through">
                {formatMoney(variant.listPriceMinor, variant.currency)}
              </span>
            )}
            <span className="ml-auto text-xs font-bold uppercase tracking-wider text-emerald-400">
              {variant.inStock
                ? `${variant.availableToPromise} in stock`
                : 'Out of stock'}
            </span>
          </div>

          {product.variants.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-widest text-zinc-400">
                Select Edition / Size
              </div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectVariant(v.id)}
                    className={`variant-btn ${v.id === variant.id ? 'selected' : ''}`}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(attributeEntries.length > 0 || optionEntries.length > 0) && (
            <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
              <div className="mb-2 text-xs font-bold uppercase tracking-widest text-zinc-400">
                Specifications &amp; Customizations
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {[...optionEntries, ...attributeEntries].map(([k, val]) => (
                  <div key={k} className="flex flex-col">
                    <dt className="capitalize text-zinc-400">{k}</dt>
                    <dd className="font-semibold text-zinc-100">{String(val)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="mt-auto flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              className="btn btn-primary flex-1"
              disabled={!variant.inStock || isAdding}
              onClick={() => onAddToBag(variant.id)}
            >
              {isAdding ? (
                <>
                  <span className="btn-spinner" aria-hidden="true" /> Adding...
                </>
              ) : (
                <>
                  <ShoppingBag size={16} /> Add to Bag
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-ghost flex-1"
              disabled={!variant.inStock || isAdding}
              onClick={() => onBuyNow(variant.id)}
            >
              <Zap size={16} /> Buy Now
            </button>
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <Check size={14} className="text-[#c8f542]" /> Live Stock Lock
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-[#c8f542]" /> Genuine Apple Ecosystem
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}

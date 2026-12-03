import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CartDTO, ProductDTO } from '@ecommerce/shared';

interface CheckoutSlideshowProps {
  cart: CartDTO;
  products: ProductDTO[];
}

interface SlideItem {
  url: string;
  title: string;
  subtitle: string;
}

export function CheckoutSlideshow({ cart, products }: CheckoutSlideshowProps) {
  const slides: SlideItem[] = [];

  for (const item of cart.items) {
    const product = products.find((p) => p.id === item.productId);
    const images = (product?.media ?? []).filter((m) => m.mediaType !== 'video');
    if (images.length > 0) {
      for (const img of images) {
        slides.push({
          url: img.url,
          title: item.productName,
          subtitle: `${item.variantTitle} · Qty ${item.quantity}`,
        });
      }
    }
  }

  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setIdx(0);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % slides.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

  if (slides.length === 0) return null;

  const current = slides[idx] ?? slides[0];

  return (
    <div
      className="relative mt-4 overflow-hidden rounded-2xl border border-white/15 bg-zinc-900"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Checkout product images slideshow"
    >
      <div className="relative aspect-[16/9] w-full">
        <img
          src={current.url}
          alt={current.title}
          className="h-full w-full object-cover transition-opacity duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[#c8f542] uppercase tracking-wider">
              In Your Order ({idx + 1}/{slides.length})
            </div>
            <div className="text-sm font-bold text-white">{current.title}</div>
            <div className="text-xs text-zinc-300">{current.subtitle}</div>
          </div>

          {slides.length > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous product image"
                onClick={() => setIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                className="grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-black/60 text-white hover:border-[#c8f542]"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                aria-label="Next product image"
                onClick={() => setIdx((prev) => (prev + 1) % slides.length)}
                className="grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-black/60 text-white hover:border-[#c8f542]"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>

      {slides.length > 1 && (
        <div className="flex justify-center gap-1.5 bg-zinc-950/80 py-2">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => setIdx(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === idx ? 'w-5 bg-[#c8f542]' : 'w-1.5 bg-white/30'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

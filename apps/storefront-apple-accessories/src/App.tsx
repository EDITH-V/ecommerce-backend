import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Settings } from 'lucide-react';
import { CommerceClient } from '@ecommerce/sdk';
import {
  CommerceApiError,
  formatMoney,
  type AddressInput,
  type CartDTO,
  type OrderDTO,
  type PaymentAttemptDTO,
  type ProductDTO,
  type StorefrontPublicDTO,
} from '@ecommerce/shared';
import BackgroundGradient from './components/ui/background-gradient-snippet';
import { ProductViewPage } from './components/ProductViewPage';
import { CheckoutSlideshow } from './components/CheckoutSlideshow';
import { AdminPage } from './components/AdminPage';

gsap.registerPlugin(ScrollTrigger);

const STOREFRONT_KEY =
  import.meta.env.VITE_STOREFRONT_KEY || 'sf_live_apple_accessories_01';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

const METRO_BRAND = {
  name: 'Metro Objects',
  tagline: 'Apple Accessories Ordering Platform',
  instagram: 'https://www.instagram.com/metro._.gadgetz/',
  accessoriesIg: 'https://www.instagram.com/metro__accessories/',
  dm: 'https://ig.me/m/metro._.gadgetz',
  maps: 'https://maps.app.goo.gl/W2UT3ECvQNFtrSKa9',
  address:
    'No. C-10, 1/24, 3rd Cross Rd, Thillai Nagar, Tennur, Tiruchirappalli, Tamil Nadu 620018',
  hours: 'Open daily · till 10 PM',
  phones: [
    { label: 'Sales', display: '93630 55794', tel: '+919363055794' },
    { label: 'Store', display: '70100 92182', tel: '+917010092182' },
  ],
  marquees: [
    'iPhone MagSafe Cases & Wallets',
    '240W USB-C & Thunderbolt 4',
    '70W GaN & 3-in-1 Qi2 Docks',
    'Apple Watch Ultra Bands',
    'AirPods Pro & Max Gear',
    'iPad Pro M4 & Pencil Pro',
    'MacBook Risers & AirTag Loops',
    'Instant Stock · Express Dispatch',
  ],
};

export function App() {
  const sdk = useMemo(
    () =>
      new CommerceClient({
        baseUrl: API_BASE_URL,
        storefrontKey: STOREFRONT_KEY,
      }),
    []
  );

  const curtainRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const catalogGridRef = useRef<HTMLDivElement | null>(null);
  const bagDialogRef = useRef<HTMLDialogElement | null>(null);
  const checkoutDialogRef = useRef<HTMLDialogElement | null>(null);
  const mobileNavRef = useRef<HTMLUListElement | null>(null);

  const [view, setView] = useState<'storefront' | 'product' | 'admin'>('storefront');
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [showCurtain, setShowCurtain] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  const [storefront, setStorefront] = useState<StorefrontPublicDTO | null>(null);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [allProducts, setAllProducts] = useState<ProductDTO[]>([]);
  const [spotlightProducts, setSpotlightProducts] = useState<ProductDTO[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [addingVariantId, setAddingVariantId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartDTO | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Checkout & Order state
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [address, setAddress] = useState<AddressInput>({
    fullName: '',
    phone: '',
    email: '',
    line1: '',
    city: 'Tiruchirappalli',
    state: 'Tamil Nadu',
    postalCode: '620018',
    country: 'IN',
  });
  const [paymentAttempt, setPaymentAttempt] = useState<PaymentAttemptDTO | null>(null);
  const [completedOrder, setCompletedOrder] = useState<OrderDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const refreshStorefrontAndCatalog = useCallback(async () => {
    const [sf, prodRes] = await Promise.all([
      sdk.getStorefront(),
      sdk.listProducts({ limit: 50 }),
    ]);
    setStorefront(sf);
    setAllProducts(prodRes.items);
    setProducts(prodRes.items);
    setSpotlightProducts(prodRes.items.slice(0, 3));
    setSelectedVariants((prev) => {
      const next = { ...prev };
      for (const p of prodRes.items) {
        if (!next[p.id] && p.variants[0]) next[p.id] = p.variants[0].id;
      }
      return next;
    });
  }, [sdk]);

  // Hash routing sync (#admin, #product/<id>)
  useEffect(() => {
    const syncHash = () => {
      const h = window.location.hash;
      if (h === '#admin') {
        setView('admin');
      } else if (h.startsWith('#product/')) {
        const id = decodeURIComponent(h.slice('#product/'.length));
        setActiveProductId(id);
        setView('product');
      } else {
        setView('storefront');
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  // Sticky header scroll elevation
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Kinetic Curtain Loader
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setShowCurtain(false);
      return;
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => setShowCurtain(false),
      });

      tl.from('.loader-curtain__word', {
        yPercent: 115,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: 'power4.out',
      })
        .to(
          '.loader-curtain__bar',
          {
            scaleX: 1,
            duration: 0.6,
            ease: 'power2.inOut',
          },
          '-=0.25'
        )
        .to('.loader-curtain', {
          yPercent: -100,
          duration: 0.55,
          ease: 'power4.inOut',
          delay: 0.08,
        });
    }, curtainRef);

    return () => ctx.revert();
  }, []);

  // Hero wordmark entrance after curtain lifts
  useEffect(() => {
    if (showCurtain || view !== 'storefront' || !heroRef.current) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero__word', {
        yPercent: 105,
        opacity: 0,
        duration: 0.75,
        stagger: 0.08,
        ease: 'power4.out',
      });
      gsap.from('.hero__sub, .hero__cta-row, .spotlight-card', {
        y: 18,
        opacity: 0,
        duration: 0.55,
        stagger: 0.07,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, heroRef);

    return () => ctx.revert();
  }, [showCurtain, view]);

  // GSAP Product Card Reveal
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || loading || view !== 'storefront' || products.length === 0 || !catalogGridRef.current)
      return;

    const ctx = gsap.context(() => {
      gsap.from('.card', {
        y: 22,
        opacity: 0,
        duration: 0.45,
        stagger: 0.04,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, catalogGridRef);

    return () => ctx.revert();
  }, [loading, products, view]);

  // Initial load
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        await refreshStorefrontAndCatalog();
        const savedCartId = localStorage.getItem('commerce_cart_id');
        if (savedCartId) {
          try {
            const existing = await sdk.getCart(savedCartId);
            setCart(existing);
          } catch {
            localStorage.removeItem('commerce_cart_id');
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load storefront.');
      } finally {
        setLoading(false);
      }
    })();
  }, [sdk, refreshStorefrontAndCatalog]);

  // Filter products when category or search changes
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await sdk.listProducts({
          category: selectedCategory === 'All' ? undefined : selectedCategory,
          q: search.trim() || undefined,
          limit: 50,
        });
        setProducts(res.items);
      } catch (err) {
        console.error(err);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [sdk, selectedCategory, search]);

  function openProductPage(productId: string) {
    setActiveProductId(productId);
    setView('product');
    window.location.hash = `#product/${encodeURIComponent(productId)}`;
  }

  function openAdminPage() {
    setView('admin');
    window.location.hash = '#admin';
  }

  function backToStorefront() {
    setView('storefront');
    window.location.hash = '#top';
  }

  function openBag() {
    bagDialogRef.current?.showModal();
  }

  function closeBag() {
    bagDialogRef.current?.close();
  }

  function openCheckout() {
    closeBag();
    setCompletedOrder(null);
    setPaymentAttempt(null);
    checkoutDialogRef.current?.showModal();
  }

  function closeCheckout() {
    checkoutDialogRef.current?.close();
  }

  function closeMobileNav() {
    mobileNavRef.current?.hidePopover?.();
  }

  async function ensureCart(): Promise<CartDTO> {
    if (cart) return cart;
    const created = await sdk.createCart();
    localStorage.setItem('commerce_cart_id', created.id);
    setCart(created);
    return created;
  }

  async function addItemToCart(variantId: string) {
    setErrorMsg(null);
    setAddingVariantId(variantId);
    try {
      const activeCart = await ensureCart();
      const existingQty = activeCart.items.find((i) => i.variantId === variantId)?.quantity ?? 0;
      const updated = await sdk.setCartItem(
        activeCart.id,
        variantId,
        existingQty + 1,
        activeCart.version
      );
      setCart(updated);
      return updated;
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Could not update bag.');
      return null;
    } finally {
      setAddingVariantId(null);
    }
  }

  async function handleAddToBag(variantId: string) {
    const updated = await addItemToCart(variantId);
    if (updated) openBag();
  }

  async function handleBuyNow(variantId: string) {
    const updated = await addItemToCart(variantId);
    if (updated) openCheckout();
  }

  async function handleUpdateQty(variantId: string, quantity: number) {
    if (!cart) return;
    try {
      setErrorMsg(null);
      const updated = await sdk.setCartItem(cart.id, variantId, quantity, cart.version);
      if (appliedPromo && updated.items.length > 0) {
        const withPromo = await sdk.getCart(updated.id, appliedPromo);
        setCart(withPromo);
      } else {
        setCart(updated);
      }
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Failed to update quantity.');
    }
  }

  async function handleApplyPromo() {
    if (!cart) return;
    try {
      setErrorMsg(null);
      const updated = await sdk.getCart(cart.id, promoCode.trim() || undefined);
      setCart(updated);
      setAppliedPromo(promoCode.trim() || undefined);
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Invalid promo code.');
    }
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!cart) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      const checkout = await sdk.createCheckout({
        cartId: cart.id,
        fulfillmentMode,
        address,
        promoCode: appliedPromo,
        expectedGrandTotalMinor: cart.quote?.grandTotalMinor,
      });
      const payment = await sdk.initiatePayment(checkout.checkoutId);
      setPaymentAttempt(payment);
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSimulateGateway(outcome: 'payment.captured' | 'payment.failed') {
    if (!paymentAttempt) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      await sdk.simulateSandboxPayment(
        paymentAttempt.provider,
        paymentAttempt.providerReference,
        outcome
      );
      const order = await sdk.getOrder(paymentAttempt.orderId);
      setCompletedOrder(order);
      setPaymentAttempt(null);
      setCart(null);
      localStorage.removeItem('commerce_cart_id');
      await refreshStorefrontAndCatalog();
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Payment confirmation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const totalBagCount = cart?.items.reduce((acc, i) => acc + i.quantity, 0) ?? 0;
  const activeProduct =
    allProducts.find((p) => p.id === activeProductId) ??
    products.find((p) => p.id === activeProductId) ??
    null;

  return (
    <div className="relative min-h-dvh">
      {/* Dark-themed Background Gradient */}
      <BackgroundGradient variant="aurora" />

      {/* Kinetic Curtain Preloader */}
      {showCurtain && (
        <div className="loader-curtain" ref={curtainRef} aria-hidden="true">
          <div className="loader-curtain__inner">
            <div className="loader-curtain__eyebrow">
              <span>Apple Accessories Ordering</span>
              <span>Live Edge Catalog</span>
            </div>
            <p className="loader-curtain__wordmark">
              <span className="loader-curtain__word">Metro</span>
              <span className="loader-curtain__word loader-curtain__word--serif">Objects</span>
            </p>
            <div className="loader-curtain__track">
              <div className="loader-curtain__bar" />
            </div>
            <div className="loader-curtain__status">
              <span className="loader-orb" />
              <span>Preparing MagSafe, USB-C, Watch &amp; Mac accessories...</span>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Studio Header */}
      <header className={`topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="topbar-inner">
          <a
            href="#top"
            className="brand"
            aria-label="Metro Objects Home"
            onClick={(e) => {
              e.preventDefault();
              backToStorefront();
            }}
          >
            <span className="dot" />
            <span>
              Metro<b>Objects</b>
            </span>
          </a>

          <nav className="site-nav" aria-label="Primary">
            <button
              type="button"
              className="btn btn-ghost btn-sm menu-button"
              popoverTarget="mobile-nav"
              popoverTargetAction="toggle"
              aria-controls="mobile-nav"
            >
              Menu
            </button>

            <ul id="mobile-nav" ref={mobileNavRef} className="mobile-nav-popover" popover="auto">
              <li>
                <a
                  href="#catalog"
                  onClick={() => {
                    backToStorefront();
                    closeMobileNav();
                  }}
                >
                  Order All Accessories
                </a>
              </li>
              <li>
                <a
                  href="#visit"
                  onClick={() => {
                    backToStorefront();
                    closeMobileNav();
                  }}
                >
                  Store &amp; Pickup
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    openAdminPage();
                    closeMobileNav();
                  }}
                >
                  Admin Console
                </button>
              </li>
            </ul>

            <ul className="nav-links">
              <li>
                <a
                  href="#catalog"
                  aria-current={view === 'storefront' ? 'page' : undefined}
                  onClick={() => {
                    if (view !== 'storefront') backToStorefront();
                  }}
                >
                  Order Accessories
                </a>
              </li>
              <li>
                <a
                  href="#visit"
                  onClick={() => {
                    if (view !== 'storefront') backToStorefront();
                  }}
                >
                  Store &amp; Pickup
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openAdminPage}
                  className="inline-flex items-center gap-1.5"
                >
                  <Settings size={14} /> Admin
                </button>
              </li>
            </ul>
          </nav>

          <div className="topbar-actions">
            <div className="search-wrap">
              <input
                className="search-input"
                type="search"
                aria-label="Search Apple accessories"
                placeholder="Search MagSafe, GaN, Watch, iPad..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (view !== 'storefront') backToStorefront();
                }}
              />
            </div>
            <button type="button" className="btn btn-primary" onClick={openBag}>
              Bag ({totalBagCount})
            </button>
          </div>
        </div>
      </header>

      {view === 'admin' ? (
        <AdminPage
          sdk={sdk}
          storefront={storefront}
          products={allProducts}
          onRefreshData={refreshStorefrontAndCatalog}
          onBack={backToStorefront}
        />
      ) : view === 'product' && activeProduct ? (
        <ProductViewPage
          product={activeProduct}
          selectedVariantId={selectedVariants[activeProduct.id]}
          onSelectVariant={(vid) =>
            setSelectedVariants((prev) => ({ ...prev, [activeProduct.id]: vid }))
          }
          onAddToBag={handleAddToBag}
          onBuyNow={handleBuyNow}
          onBack={backToStorefront}
          addingVariantId={addingVariantId}
        />
      ) : (
        <>
          {/* Editorial Hero — Large "Metro Objects" Wordmark (No Banners) + Instant Ordering Cues */}
          <section className="hero" id="top" ref={heroRef}>
            <div className="hero__inner">
              <div className="hero__top-strip">
                <span className="eyebrow">
                  <i className="dot" />{' '}
                  {storefront?.storefront.tagline ||
                    'Official Apple Accessories Ordering Platform'}
                </span>
                <div className="hero__trust-pills">
                  <span className="pill">Live Stock</span>
                  <span className="pill">1-Click Bag</span>
                  <span className="pill">Express Dispatch</span>
                  <span className="pill">Store Pickup</span>
                </div>
              </div>

              <h1 className="hero__wordmark">
                <span className="hero__wordmark-line">
                  <span className="hero__word">Metro</span>
                  <span className="hero__word hero__word--objects">Objects</span>
                  <span className="hero__order-badge">Order Online</span>
                </span>
              </h1>

              <div className="hero__grid">
                <div>
                  <p className="hero__sub">
                    Order every genuine Apple accessory in one place —{' '}
                    <strong>MagSafe cases &amp; wallets</strong>,{' '}
                    <strong>240W USB-C &amp; Thunderbolt 4 cables</strong>,{' '}
                    <strong>GaN fast chargers</strong>, <strong>Apple Watch bands</strong>,{' '}
                    <strong>AirPods</strong>, <strong>iPad</strong> &amp; <strong>Mac</strong>{' '}
                    gear. Instant bag, live stock, checkout in seconds.
                  </p>
                  <div className="hero__cta-row">
                    <a href="#catalog" className="btn btn-primary">
                      Start Ordering ↓
                    </a>
                    <button type="button" className="btn btn-accent" onClick={openBag}>
                      View Bag ({totalBagCount})
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={openAdminPage}>
                      <Settings size={15} /> Admin Studio
                    </button>
                  </div>
                </div>

                {/* Interactive Quick-Order Spotlight */}
                <div className="hero__spotlight" aria-label="Quick order featured accessories">
                  {spotlightProducts.map((p) => {
                    const v = p.variants[0];
                    if (!v) return null;
                    const isAdding = addingVariantId === v.id;
                    return (
                      <div key={p.id} className="spotlight-card">
                        <div
                          className="spotlight-card__top"
                          onClick={() => openProductPage(p.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') openProductPage(p.id);
                          }}
                        >
                          {p.media[0] && (
                            <img
                              className="spotlight-card__thumb"
                              src={p.media[0].url}
                              alt={p.name}
                            />
                          )}
                          <div>
                            <div className="spotlight-card__cat">{p.category}</div>
                            <div className="spotlight-card__title">{p.name}</div>
                          </div>
                        </div>
                        <div className="spotlight-card__foot">
                          <span className="spotlight-card__price">
                            {formatMoney(v.priceMinor, v.currency)}
                          </span>
                          <button
                            type="button"
                            className="btn btn-accent btn-sm"
                            disabled={!v.inStock || isAdding}
                            onClick={() => handleAddToBag(v.id)}
                          >
                            {isAdding ? <span className="btn-spinner" aria-hidden="true" /> : '+ Add'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Scrolling Category Marquee */}
          <div className="marquee" aria-hidden="true">
            <div className="marquee__track">
              {[...METRO_BRAND.marquees, ...METRO_BRAND.marquees].map((item, idx) => (
                <span className="marquee__item" key={idx}>
                  <b>◆</b> {item}
                </span>
              ))}
            </div>
          </div>

          {/* Product Ordering Catalog */}
          <main className="container" id="catalog">
            <div className="section-head">
              <div>
                <span className="eyebrow">01 — All Apple Accessories</span>
                <h2 className="h2">
                  Pick your gear,
                  <br />
                  <em className="serif">order in seconds.</em>
                </h2>
              </div>

              <div className="promo-strip">
                <span>
                  Code <code>APPLE10</code> for 10% off above ₹1,500 · Free shipping above{' '}
                  <strong>
                    {formatMoney(storefront?.commerce.freeShippingThresholdMinor ?? 199900)}
                  </strong>
                </span>
              </div>
            </div>

            {errorMsg && <div className="alert alert-error">{errorMsg}</div>}

            <div className="catalog-toolbar">
              <div className="categories" role="tablist" aria-label="Apple accessory categories">
                {['All', ...(storefront?.categories ?? [])].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === cat}
                    className={`cat-pill ${selectedCategory === cat ? 'active' : ''}`}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {!loading && (
                <span className="catalog-count">
                  {products.length} {products.length === 1 ? 'accessory' : 'accessories'} ready to
                  order
                </span>
              )}
            </div>

            {loading ? (
              <div className="grid" aria-label="Loading accessories">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="skeleton-card" aria-hidden="true">
                    <div className="skeleton-box skeleton-img" />
                    <div className="skeleton-box skeleton-line short" />
                    <div className="skeleton-box skeleton-line medium" />
                    <div className="skeleton-box skeleton-line short" />
                    <div className="skeleton-box skeleton-btn" />
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>
                No Apple accessories matched your filter. Try clearing the search or choosing
                another category.
              </p>
            ) : (
              <div className="grid" ref={catalogGridRef}>
                {products.map((product) => {
                  const activeVarId = selectedVariants[product.id] ?? product.variants[0]?.id;
                  const variant =
                    product.variants.find((v) => v.id === activeVarId) ?? product.variants[0];
                  if (!variant) return null;
                  const isAdding = addingVariantId === variant.id;
                  const imgCount = product.media.filter((m) => m.mediaType !== 'video').length;

                  return (
                    <article key={product.id} className="card">
                      <div
                        className="card-img-wrap"
                        onClick={() => openProductPage(product.id)}
                        role="button"
                        tabIndex={0}
                        aria-label={`View ${product.name}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') openProductPage(product.id);
                        }}
                      >
                        {product.media[0] && (
                          <img
                            className="card-img"
                            src={product.media[0].url}
                            alt={product.media[0].altText || product.name}
                            loading="lazy"
                          />
                        )}
                        {variant.discountPercent > 0 && (
                          <span className="discount-badge">{variant.discountPercent}% OFF</span>
                        )}
                        {imgCount > 1 && (
                          <span className="media-count-badge">{imgCount} photos</span>
                        )}
                      </div>

                      <div className="card-body">
                        <div className="card-meta">
                          {product.brand} · {product.category}
                        </div>
                        <h3
                          className="card-title"
                          onClick={() => openProductPage(product.id)}
                        >
                          {product.name}
                        </h3>
                        <p className="card-desc">{product.description}</p>

                        {product.variants.length > 1 && (
                          <div className="variant-row">
                            {product.variants.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                className={`variant-btn ${v.id === variant.id ? 'selected' : ''}`}
                                onClick={() =>
                                  setSelectedVariants((prev) => ({ ...prev, [product.id]: v.id }))
                                }
                              >
                                {v.title}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="card-spacer">
                          <div className="price-row">
                            <span className="price-now">
                              {formatMoney(variant.priceMinor, variant.currency)}
                            </span>
                            {variant.listPriceMinor &&
                              variant.listPriceMinor > variant.priceMinor && (
                                <span className="price-mrp">
                                  {formatMoney(variant.listPriceMinor, variant.currency)}
                                </span>
                              )}
                          </div>

                          <div className={`stock-text ${variant.inStock ? '' : 'out'}`}>
                            {variant.inStock
                              ? `In stock (${variant.availableToPromise} ready)`
                              : 'Out of stock'}
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="btn btn-primary flex-1"
                              disabled={!variant.inStock || isAdding}
                              onClick={() => handleAddToBag(variant.id)}
                            >
                              {isAdding ? (
                                <>
                                  <span className="btn-spinner" aria-hidden="true" /> Adding...
                                </>
                              ) : variant.inStock ? (
                                'Add to Bag'
                              ) : (
                                'Unavailable'
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() => openProductPage(product.id)}
                            >
                              View
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </main>

          {/* Store & Pickup Strip */}
          <section className="store-strip" id="visit">
            <div className="store-strip__inner">
              <div className="info-card">
                <span className="eyebrow">02 — Flagship Pickup</span>
                <h3>Thillai Nagar, Trichy</h3>
                <address>{METRO_BRAND.address}</address>
                <p style={{ marginTop: 8 }}>
                  <i className="dot" style={{ marginRight: 8 }} />
                  {METRO_BRAND.hours}
                </p>
                <a
                  className="link-ink"
                  href={METRO_BRAND.maps}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Get directions on Google Maps ↗
                </a>
              </div>

              <div className="info-card">
                <span className="eyebrow">03 — Order Desk</span>
                <h3>Sales &amp; Support</h3>
                <p>
                  Sales:{' '}
                  <a href={`tel:${METRO_BRAND.phones[0].tel}`} style={{ color: 'var(--ink)' }}>
                    {METRO_BRAND.phones[0].display}
                  </a>
                </p>
                <p style={{ marginTop: 4 }}>
                  Store:{' '}
                  <a href={`tel:${METRO_BRAND.phones[1].tel}`} style={{ color: 'var(--ink)' }}>
                    {METRO_BRAND.phones[1].display}
                  </a>
                </p>
                <a
                  className="link-ink"
                  href={METRO_BRAND.dm}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  DM @metro._.gadgetz on Instagram ↗
                </a>
              </div>

              <div className="info-card">
                <span className="eyebrow">04 — Ordering Promise</span>
                <h3>Genuine Apple Ecosystem</h3>
                <p>
                  Every MagSafe case, GaN adapter, Thunderbolt cable, Watch band, and iPad stand is
                  stock-locked in real time at checkout so your order is never oversold.
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="footer">
        <span>
          © {new Date().getFullYear()} {METRO_BRAND.name} ·{' '}
          {storefront?.storefront.tagline || METRO_BRAND.tagline}
        </span>
        <span className="footer__links">
          <a href={METRO_BRAND.instagram} target="_blank" rel="noopener noreferrer">
            @metro._.gadgetz
          </a>
          <a href={METRO_BRAND.accessoriesIg} target="_blank" rel="noopener noreferrer">
            @metro__accessories
          </a>
          <button
            type="button"
            onClick={openAdminPage}
            className="bg-transparent border-0 text-inherit cursor-pointer underline"
          >
            Admin Console
          </button>
        </span>
      </footer>

      {/* Native <dialog> Slide-over Bag Drawer */}
      <dialog
        ref={bagDialogRef}
        className="dialog-panel dialog-drawer"
        aria-labelledby="bag-title"
        closedby="any"
        onClick={(e) => {
          if (e.target === bagDialogRef.current) closeBag();
        }}
      >
        <div className="dialog-head">
          <h2 id="bag-title">Your Bag ({totalBagCount})</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={closeBag}>
            Close
          </button>
        </div>

        {!cart || cart.items.length === 0 ? (
          <p style={{ color: 'var(--muted)', marginTop: 24 }}>
            Your bag is empty. Pick an Apple accessory to get started.
          </p>
        ) : (
          <>
            <div className="bag-list">
              {cart.items.map((item) => (
                <div key={item.variantId} className="bag-item">
                  <div>
                    <div style={{ fontWeight: 700 }}>{item.productName}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {item.variantTitle} · {formatMoney(item.unitPriceMinor, cart.currency)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Decrease quantity of ${item.productName}`}
                      onClick={() => handleUpdateQty(item.variantId, item.quantity - 1)}
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Increase quantity of ${item.productName}`}
                      onClick={() => handleUpdateQty(item.variantId, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="promo-row">
              <input
                className="input"
                placeholder="Promo code (e.g. APPLE10)"
                aria-label="Promo code"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
              />
              <button type="button" className="btn btn-ghost" onClick={handleApplyPromo}>
                Apply
              </button>
            </div>

            {cart.quote && (
              <div style={{ marginTop: 20 }}>
                <div className="summary-line">
                  <span>Subtotal</span>
                  <span>{formatMoney(cart.quote.lineSubtotalMinor, cart.currency)}</span>
                </div>
                {cart.quote.discountTotalMinor > 0 && (
                  <div className="summary-line" style={{ color: 'var(--success)' }}>
                    <span>Promo ({cart.quote.promoCode})</span>
                    <span>-{formatMoney(cart.quote.discountTotalMinor, cart.currency)}</span>
                  </div>
                )}
                <div className="summary-line">
                  <span>Tax (GST)</span>
                  <span>{formatMoney(cart.quote.taxTotalMinor, cart.currency)}</span>
                </div>
                <div className="summary-line">
                  <span>Shipping</span>
                  <span>
                    {cart.quote.shippingTotalMinor === 0
                      ? 'FREE'
                      : formatMoney(cart.quote.shippingTotalMinor, cart.currency)}
                  </span>
                </div>
                <div className="summary-total">
                  <span>Total</span>
                  <span>{formatMoney(cart.quote.grandTotalMinor, cart.currency)}</span>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 20, width: '100%' }}
              onClick={openCheckout}
            >
              Proceed to Checkout
            </button>
          </>
        )}
      </dialog>

      {/* Native <dialog> Checkout / Payment / Order Confirmation Modal (with Product Slideshow) */}
      <dialog
        ref={checkoutDialogRef}
        className="dialog-panel"
        aria-labelledby="checkout-title"
        closedby="any"
        onClick={(e) => {
          if (e.target === checkoutDialogRef.current) closeCheckout();
        }}
      >
        {completedOrder ? (
          <div>
            <div className="dialog-head">
              <h2 id="checkout-title">Order {completedOrder.orderNumber}</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeCheckout}>
                Close
              </button>
            </div>
            <div
              className={`alert ${
                completedOrder.state === 'confirmed' ? 'alert-success' : 'alert-error'
              }`}
              style={{ marginTop: 16 }}
            >
              Order <strong>{completedOrder.orderNumber}</strong> is{' '}
              <strong>{completedOrder.state.toUpperCase()}</strong>
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)' }}>
              {completedOrder.fulfillmentMode === 'pickup'
                ? 'Store Pickup at Metro Objects, Thillai Nagar, Trichy'
                : `Shipping to: ${completedOrder.address.fullName}, ${completedOrder.address.line1}, ${completedOrder.address.city} (${completedOrder.address.postalCode})`}
            </p>
            <div style={{ margin: '16px 0' }}>
              {completedOrder.lines.map((l) => (
                <div key={l.id} className="summary-line">
                  <span>
                    {l.productName} ({l.variantTitle}) × {l.quantity}
                  </span>
                  <span>{formatMoney(l.lineTotalMinor, completedOrder.currency)}</span>
                </div>
              ))}
              <div className="summary-total">
                <span>Paid Total</span>
                <span>{formatMoney(completedOrder.grandTotalMinor, completedOrder.currency)}</span>
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={closeCheckout}>
              Continue Ordering
            </button>
          </div>
        ) : paymentAttempt ? (
          <div>
            <div className="dialog-head">
              <h2 id="checkout-title">Complete Payment</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeCheckout}>
                Close
              </button>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 14 }}>
              Provider: <strong>{paymentAttempt.provider}</strong> · Ref:{' '}
              <code>{paymentAttempt.providerReference}</code>
            </p>
            <p style={{ fontSize: 22, fontWeight: 800, margin: '12px 0' }}>
              Amount: {formatMoney(paymentAttempt.amountMinor, paymentAttempt.currency)}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => handleSimulateGateway('payment.captured')}
              >
                {submitting && <span className="btn-spinner" aria-hidden="true" />}
                Simulate Payment Success
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={submitting}
                onClick={() => handleSimulateGateway('payment.failed')}
              >
                Simulate Payment Failure
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePlaceOrder}>
            <div className="dialog-head">
              <h2 id="checkout-title">Checkout</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeCheckout}>
                Close
              </button>
            </div>

            {cart && cart.items.length > 0 && (
              <CheckoutSlideshow cart={cart} products={allProducts} />
            )}

            <div className="form-grid">
              <div className="form-field full">
                <label htmlFor="fulfillment">Fulfillment</label>
                <select
                  id="fulfillment"
                  value={fulfillmentMode}
                  onChange={(e) => setFulfillmentMode(e.target.value as 'delivery' | 'pickup')}
                >
                  <option value="delivery">Home Delivery</option>
                  <option value="pickup">Store Pickup — Thillai Nagar, Trichy</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="fullName">Full Name</label>
                <input
                  id="fullName"
                  name="name"
                  autoComplete="name"
                  required
                  autoFocus
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor="phone">Phone</label>
                <input
                  id="phone"
                  name="tel"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={address.phone}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                />
              </div>
              <div className="form-field full">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={address.email}
                  onChange={(e) => setAddress({ ...address, email: e.target.value })}
                />
              </div>
              <div className="form-field full">
                <label htmlFor="line1">Address Line 1</label>
                <input
                  id="line1"
                  name="address-line1"
                  autoComplete="address-line1"
                  required
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor="city">City</label>
                <input
                  id="city"
                  name="address-level2"
                  autoComplete="address-level2"
                  required
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor="postalCode">Postal Code</label>
                <input
                  id="postalCode"
                  name="postal-code"
                  autoComplete="postal-code"
                  required
                  value={address.postalCode}
                  onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? (
                  <>
                    <span className="btn-spinner" aria-hidden="true" /> Reserving Stock...
                  </>
                ) : (
                  'Reserve & Pay'
                )}
              </button>
              <button type="button" className="btn btn-ghost" onClick={closeCheckout}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}

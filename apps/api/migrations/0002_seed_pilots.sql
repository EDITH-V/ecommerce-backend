-- Seed Pilot Tenants:
-- 1. apple-accessories ("iGear Studio" - Apple Mobile Accessories Storefront)
-- 2. playful-toys ("Playful Toys" - Future Pluggable Vertical Demo Tenant)

-- Tenants
INSERT OR IGNORE INTO tenants (id, slug, name, status, storefront_key, default_locale, default_currency)
VALUES
  ('t_apple_acc', 'apple-accessories', 'iGear Studio — Apple Accessories', 'active', 'sf_live_apple_accessories_01', 'en-IN', 'INR'),
  ('t_playful_toys', 'playful-toys', 'Playful Toys — Kids & STEM', 'active', 'sf_live_playful_toys_02', 'en-IN', 'INR');

INSERT OR IGNORE INTO tenant_domains (id, tenant_id, hostname, is_primary, verified)
VALUES
  ('td_apple_1', 't_apple_acc', 'apple-accessories.local', 1, 1),
  ('td_apple_2', 't_apple_acc', 'localhost', 0, 1),
  ('td_toys_1', 't_playful_toys', 'playful-toys.local', 1, 1);

INSERT OR IGNORE INTO tenant_config_revisions (id, tenant_id, revision, schema_version, config_json, is_active, activated_at, actor)
VALUES
  (
    'tcr_apple_1',
    't_apple_acc',
    1,
    '1.0',
    '{"schemaVersion":"1.0","tenant":{"slug":"apple-accessories","name":"iGear Studio — Apple Accessories","domains":["apple-accessories.local","localhost"],"locales":["en-IN"],"defaultLocale":"en-IN","currencies":["INR"],"defaultCurrency":"INR"},"storefront":{"theme":"minimal-cupertino@1.0.0","brandColor":"#1D1D1F","accentColor":"#0071E3","tagline":"Precision-crafted accessories for iPhone, AirPods, Mac & Watch","allowDiscountDisplay":true},"commerce":{"guestCheckout":true,"cartReservation":false,"reservationTtlSeconds":900,"pricePolicy":"standard-v1","promotionPolicy":"standard-v1","inventoryPolicy":"location-available-to-promise-v1","fulfillmentModes":["delivery","pickup"],"taxRateBps":1800,"flatShippingMinor":9900,"freeShippingThresholdMinor":199900},"integrations":{"paymentProvider":"sandbox-razorpay","taxProvider":"configured-policy","inventorySource":"platform-ledger","corsOrigins":["*"]}}',
    1,
    datetime('now'),
    'system:seed'
  ),
  (
    'tcr_toys_1',
    't_playful_toys',
    1,
    '1.0',
    '{"schemaVersion":"1.0","tenant":{"slug":"playful-toys","name":"Playful Toys — Kids & STEM","domains":["playful-toys.local"],"locales":["en-IN"],"defaultLocale":"en-IN","currencies":["INR"],"defaultCurrency":"INR"},"storefront":{"theme":"playful-blocks@1.0.0","brandColor":"#FF5A5F","accentColor":"#00A699","tagline":"Creative STEM, RC & building toys for curious minds","allowDiscountDisplay":true},"commerce":{"guestCheckout":true,"cartReservation":false,"reservationTtlSeconds":900,"pricePolicy":"standard-v1","promotionPolicy":"standard-v1","inventoryPolicy":"location-available-to-promise-v1","fulfillmentModes":["delivery"],"taxRateBps":1200,"flatShippingMinor":7900,"freeShippingThresholdMinor":149900},"integrations":{"paymentProvider":"sandbox-razorpay","taxProvider":"configured-policy","inventorySource":"platform-ledger","corsOrigins":["*"]}}',
    1,
    datetime('now'),
    'system:seed'
  );

-- Inventory Locations & Price Lists
INSERT OR IGNORE INTO inventory_locations (id, tenant_id, code, name, is_default)
VALUES
  ('loc_apple_blr', 't_apple_acc', 'BLR-HUB-01', 'Bengaluru Central Fulfillment', 1),
  ('loc_toys_mum', 't_playful_toys', 'MUM-HUB-01', 'Mumbai West Fulfillment', 1);

INSERT OR IGNORE INTO price_lists (id, tenant_id, name, currency, is_default)
VALUES
  ('pl_apple_inr', 't_apple_acc', 'India Retail INR', 'INR', 1),
  ('pl_toys_inr', 't_playful_toys', 'India Retail INR', 'INR', 1);

-- Promotions
INSERT OR IGNORE INTO promotions (id, tenant_id, code, description, discount_type, discount_value, min_subtotal_minor, max_discount_minor, is_active)
VALUES
  ('promo_apple_10', 't_apple_acc', 'APPLE10', '10% off on orders above ₹1,500 (up to ₹750)', 'percentage', 10, 150000, 75000, 1),
  ('promo_apple_200', 't_apple_acc', 'WELCOME200', 'Flat ₹200 off on orders above ₹999', 'fixed_minor', 20000, 99900, 20000, 1),
  ('promo_toys_15', 't_playful_toys', 'PLAY15', '15% off on toys above ₹1,000', 'percentage', 15, 100000, 50000, 1);

-- ==========================================
-- TENANT 1: APPLE ACCESSORIES CATALOG
-- ==========================================
INSERT OR IGNORE INTO products (id, tenant_id, sku, slug, name, description, category, brand, status, attributes_json)
VALUES
  ('prod_magsafe_case', 't_apple_acc', 'AP-CASE-01', 'magsafe-silicone-case-iphone-16', 'MagSafe Silicone Case with Camera Control', 'Silky, soft-touch silicone exterior with microfiber lining and built-in MagSafe magnets that align perfectly with iPhone 16 Pro series.', 'MagSafe Cases', 'Apple', 'active', '{"compatibility":"iPhone 16 Pro / 16 Pro Max","magsafe":true}'),
  ('prod_clear_case', 't_apple_acc', 'AP-CASE-02', 'magsafe-clear-case-iphone-16', 'MagSafe Clear Polycarbonate Case', 'Thin, light, and easy to grip — optically clear polycarbonate with scratch-resistant coating that resists yellowing.', 'MagSafe Cases', 'Apple', 'active', '{"compatibility":"iPhone 16 / 16 Pro","magsafe":true}'),
  ('prod_usbc_cable', 't_apple_acc', 'AP-CBL-01', '240w-usbc-woven-charge-cable', '240W USB-C Woven Charge Cable', 'High-durability braided USB-C to USB-C cable supporting fast charging up to 240W for MacBook Pro, iPad, and iPhone 15/16.', 'Cables & Adapters', 'Apple', 'active', '{"wattage":"240W","connector":"USB-C to USB-C"}'),
  ('prod_gan_charger', 't_apple_acc', 'AP-CHG-01', '35w-dual-usbc-compact-adapter', '35W Dual USB-C Port Compact Power Adapter', 'Charge two devices simultaneously at home, in the office, or on the go with compact folding prongs.', 'Power & Chargers', 'Apple', 'active', '{"wattage":"35W","ports":2}'),
  ('prod_magsafe_puck', 't_apple_acc', 'AP-CHG-02', 'magsafe-charger-25w-qi2', 'MagSafe Charger (25W Fast Wireless)', 'Snap-on wireless charging up to 25W for iPhone 16 and Qi2 devices with integrated braided USB-C cable.', 'Power & Chargers', 'Apple', 'active', '{"wattage":"25W","standard":"MagSafe / Qi2"}'),
  ('prod_airpods_case', 't_apple_acc', 'AP-AUD-01', 'leather-airpods-pro-2-case', 'Full-Grain MagSafe Case for AirPods Pro (2nd Gen)', 'Precision-molded full-grain leather case with lanyard loop, speaker cutouts, and MagSafe charging support.', 'Audio & AirPods', 'Native Union', 'active', '{"compatibility":"AirPods Pro 2 (USB-C / Lightning)"}'),
  ('prod_watch_band', 't_apple_acc', 'AP-WCH-01', 'milanese-loop-titanium-49mm', 'Titanium Milanese Loop for Apple Watch', 'Corrosion-resistant aerospace-grade titanium mesh with parachute-style buckle for Apple Watch Ultra & Series 10.', 'Watch Bands', 'Apple', 'active', '{"material":"Titanium","sizes":"44mm / 45mm / 46mm / 49mm"}'),
  ('prod_screen_glass', 't_apple_acc', 'AP-SCR-01', 'sapphire-privacy-tempered-glass', 'UltraGlass 2 Privacy Screen Protector', '2-way privacy filter with antimicrobial coating and Easy Align tray for bubble-free installation.', 'Screen Protection', 'Belkin', 'active', '{"hardness":"9H","privacy":"2-Way 28deg"}');

-- Variants
INSERT OR IGNORE INTO product_variants (id, tenant_id, product_id, sku, title, options_json, unit)
VALUES
  ('var_case_blk_16p', 't_apple_acc', 'prod_magsafe_case', 'AP-CASE-01-BLK-16P', 'Black / iPhone 16 Pro', '{"color":"Black","model":"iPhone 16 Pro"}', 'unit'),
  ('var_case_ult_16pm', 't_apple_acc', 'prod_magsafe_case', 'AP-CASE-01-ULT-16PM', 'Ultramarine / iPhone 16 Pro Max', '{"color":"Ultramarine","model":"iPhone 16 Pro Max"}', 'unit'),
  ('var_clear_16p', 't_apple_acc', 'prod_clear_case', 'AP-CASE-02-CLR-16P', 'Crystal Clear / iPhone 16 Pro', '{"color":"Clear","model":"iPhone 16 Pro"}', 'unit'),
  ('var_cbl_1m', 't_apple_acc', 'prod_usbc_cable', 'AP-CBL-01-1M', '1 Meter Woven', '{"length":"1m"}', 'unit'),
  ('var_cbl_2m', 't_apple_acc', 'prod_usbc_cable', 'AP-CBL-01-2M', '2 Meter Woven', '{"length":"2m"}', 'unit'),
  ('var_chg_35w', 't_apple_acc', 'prod_gan_charger', 'AP-CHG-01-35W', '35W Dual USB-C (India Plug)', '{"plug":"India Type-C/D"}', 'unit'),
  ('var_magsafe_1m', 't_apple_acc', 'prod_magsafe_puck', 'AP-CHG-02-1M', '1 Meter Integrated Cable', '{"length":"1m"}', 'unit'),
  ('var_airpods_tan', 't_apple_acc', 'prod_airpods_case', 'AP-AUD-01-TAN', 'Saddle Tan Leather', '{"color":"Saddle Tan"}', 'unit'),
  ('var_watch_nat', 't_apple_acc', 'prod_watch_band', 'AP-WCH-01-NAT', 'Natural Titanium / 49mm', '{"color":"Natural","size":"49mm"}', 'unit'),
  ('var_glass_16p', 't_apple_acc', 'prod_screen_glass', 'AP-SCR-01-16P', 'iPhone 16 Pro (6.3")', '{"model":"iPhone 16 Pro"}', 'unit');

-- Media (clean curated SVG/data-free Unsplash/placeholder URLs)
INSERT OR IGNORE INTO product_media (id, tenant_id, product_id, url, alt_text, sort_order)
VALUES
  ('med_1', 't_apple_acc', 'prod_magsafe_case', 'https://images.unsplash.com/photo-1603313011101-320f26a4f6f6?auto=format&fit=crop&w=800&q=80', 'MagSafe Silicone Case', 0),
  ('med_2', 't_apple_acc', 'prod_clear_case', 'https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?auto=format&fit=crop&w=800&q=80', 'MagSafe Clear Case', 0),
  ('med_3', 't_apple_acc', 'prod_usbc_cable', 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80', '240W USB-C Woven Cable', 0),
  ('med_4', 't_apple_acc', 'prod_gan_charger', 'https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80', '35W Dual USB-C Power Adapter', 0),
  ('med_5', 't_apple_acc', 'prod_magsafe_puck', 'https://images.unsplash.com/photo-1615526675159-e248c3021d3f?auto=format&fit=crop&w=800&q=80', 'MagSafe 25W Charger', 0),
  ('med_6', 't_apple_acc', 'prod_airpods_case', 'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=800&q=80', 'Leather AirPods Pro Case', 0),
  ('med_7', 't_apple_acc', 'prod_watch_band', 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80', 'Titanium Milanese Loop', 0),
  ('med_8', 't_apple_acc', 'prod_screen_glass', 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80', 'UltraGlass Privacy Screen Protector', 0);

-- Prices (in paise: 490000 = ₹4,900.00)
INSERT OR IGNORE INTO prices (id, tenant_id, price_list_id, variant_id, price_minor, list_price_minor, currency)
VALUES
  ('pr_1', 't_apple_acc', 'pl_apple_inr', 'var_case_blk_16p', 429900, 490000, 'INR'),
  ('pr_2', 't_apple_acc', 'pl_apple_inr', 'var_case_ult_16pm', 449900, 490000, 'INR'),
  ('pr_3', 't_apple_acc', 'pl_apple_inr', 'var_clear_16p', 399900, 490000, 'INR'),
  ('pr_4', 't_apple_acc', 'pl_apple_inr', 'var_cbl_1m', 169900, 190000, 'INR'),
  ('pr_5', 't_apple_acc', 'pl_apple_inr', 'var_cbl_2m', 249900, 290000, 'INR'),
  ('pr_6', 't_apple_acc', 'pl_apple_inr', 'var_chg_35w', 499900, 580000, 'INR'),
  ('pr_7', 't_apple_acc', 'pl_apple_inr', 'var_magsafe_1m', 389900, 450000, 'INR'),
  ('pr_8', 't_apple_acc', 'pl_apple_inr', 'var_airpods_tan', 299900, 399900, 'INR'),
  ('pr_9', 't_apple_acc', 'pl_apple_inr', 'var_watch_nat', 1499900, 1790000, 'INR'),
  ('pr_10', 't_apple_acc', 'pl_apple_inr', 'var_glass_16p', 219900, 299900, 'INR');

-- Inventory Balances
INSERT OR IGNORE INTO inventory_balances (id, tenant_id, location_id, variant_id, on_hand, reserved, safety_stock)
VALUES
  ('inv_1', 't_apple_acc', 'loc_apple_blr', 'var_case_blk_16p', 25, 0, 2),
  ('inv_2', 't_apple_acc', 'loc_apple_blr', 'var_case_ult_16pm', 18, 0, 2),
  ('inv_3', 't_apple_acc', 'loc_apple_blr', 'var_clear_16p', 30, 0, 2),
  ('inv_4', 't_apple_acc', 'loc_apple_blr', 'var_cbl_1m', 50, 0, 5),
  ('inv_5', 't_apple_acc', 'loc_apple_blr', 'var_cbl_2m', 40, 0, 5),
  ('inv_6', 't_apple_acc', 'loc_apple_blr', 'var_chg_35w', 15, 0, 2),
  ('inv_7', 't_apple_acc', 'loc_apple_blr', 'var_magsafe_1m', 20, 0, 2),
  ('inv_8', 't_apple_acc', 'loc_apple_blr', 'var_airpods_tan', 12, 0, 1),
  ('inv_9', 't_apple_acc', 'loc_apple_blr', 'var_watch_nat', 5, 0, 1),
  ('inv_10', 't_apple_acc', 'loc_apple_blr', 'var_glass_16p', 35, 0, 3);

-- ==========================================
-- TENANT 2: PLAYFUL TOYS (Future Vertical)
-- ==========================================
INSERT OR IGNORE INTO products (id, tenant_id, sku, slug, name, description, category, brand, status, attributes_json)
VALUES
  ('prod_toy_blocks', 't_playful_toys', 'TY-BLD-01', 'space-shuttle-builder-kit', 'Space Shuttle 450-Piece Builder Kit', 'Interlocking STEM building bricks for ages 7+.', 'Building Sets', 'BlockCraft', 'active', '{"age":"7+","pieces":450}'),
  ('prod_toy_rc', 't_playful_toys', 'TY-RC-01', 'offroad-stunt-rc-crawler', '4WD Off-Road Stunt RC Crawler', 'All-terrain rechargeable remote-control monster truck.', 'RC Vehicles', 'TurboKid', 'active', '{"age":"6+","battery":"USB-C Rechargeable"}');

INSERT OR IGNORE INTO product_variants (id, tenant_id, product_id, sku, title, options_json, unit)
VALUES
  ('var_toy_blocks_std', 't_playful_toys', 'prod_toy_blocks', 'TY-BLD-01-STD', 'Standard Edition (450 pcs)', '{"edition":"Standard"}', 'box'),
  ('var_toy_rc_red', 't_playful_toys', 'prod_toy_rc', 'TY-RC-01-RED', 'Crimson Red', '{"color":"Red"}', 'unit');

INSERT OR IGNORE INTO prices (id, tenant_id, price_list_id, variant_id, price_minor, list_price_minor, currency)
VALUES
  ('pr_toy_1', 't_playful_toys', 'pl_toys_inr', 'var_toy_blocks_std', 149900, 199900, 'INR'),
  ('pr_toy_2', 't_playful_toys', 'pl_toys_inr', 'var_toy_rc_red', 249900, 299900, 'INR');

INSERT OR IGNORE INTO inventory_balances (id, tenant_id, location_id, variant_id, on_hand, reserved, safety_stock)
VALUES
  ('inv_toy_1', 't_playful_toys', 'loc_toys_mum', 'var_toy_blocks_std', 20, 0, 2),
  ('inv_toy_2', 't_playful_toys', 'loc_toys_mum', 'var_toy_rc_red', 10, 0, 1);

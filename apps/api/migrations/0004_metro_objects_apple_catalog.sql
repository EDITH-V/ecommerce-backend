-- Migration 0004: Metro Objects branding + Full Apple Accessories Catalog
-- Ensures all Apple-related accessories (iPhone, MagSafe, Power, Cables, AirPods, Watch, iPad, Mac, AirTag) are orderable.

UPDATE tenants
SET name = 'Metro Objects — Apple Accessories'
WHERE id = 't_apple_acc';

UPDATE tenant_config_revisions
SET config_json = '{"schemaVersion":"1.0","tenant":{"slug":"apple-accessories","name":"Metro Objects — Apple Accessories","domains":["apple-accessories.local","localhost"],"locales":["en-IN"],"defaultLocale":"en-IN","currencies":["INR"],"defaultCurrency":"INR"},"storefront":{"theme":"metro-objects@2.0.0","brandColor":"#141413","accentColor":"#c8f542","tagline":"Order every Apple accessory — MagSafe, USB-C, GaN, Watch, AirPods, iPad & Mac","allowDiscountDisplay":true},"commerce":{"guestCheckout":true,"cartReservation":false,"reservationTtlSeconds":900,"pricePolicy":"standard-v1","promotionPolicy":"standard-v1","inventoryPolicy":"location-available-to-promise-v1","fulfillmentModes":["delivery","pickup"],"taxRateBps":1800,"flatShippingMinor":9900,"freeShippingThresholdMinor":199900},"integrations":{"paymentProvider":"sandbox-razorpay","taxProvider":"configured-policy","inventorySource":"platform-ledger","corsOrigins":["*"]}}'
WHERE id = 'tcr_apple_1';

-- Additional Apple Accessories across all Apple device families
INSERT OR IGNORE INTO products (id, tenant_id, sku, slug, name, description, category, brand, status, attributes_json)
VALUES
  ('prod_magsafe_wallet', 't_apple_acc', 'AP-CASE-03', 'magsafe-leather-wallet-findmy', 'MagSafe Studio Wallet with Find My', 'Precision-stitched vegan leather card sleeve with strong N52 MagSafe magnets for up to 3 cards.', 'MagSafe Cases', 'Metro Objects', 'active', '{"compatibility":"iPhone 12–16 Series","magsafe":true}'),
  ('prod_gan_70w', 't_apple_acc', 'AP-CHG-03', '70w-gan-macbook-fast-charger', '70W GaN Fast USB-C Power Adapter', 'Ultra-compact gallium nitride charger engineered for MacBook Air, MacBook Pro 14", and iPad Pro.', 'Power & Chargers', 'Apple', 'active', '{"wattage":"70W","ports":2}'),
  ('prod_3in1_stand', 't_apple_acc', 'AP-CHG-04', '3in1-foldable-magsafe-travel-dock', '3-in-1 Foldable MagSafe Travel Charger', 'Simultaneous Qi2 15W iPhone stand, Apple Watch fast puck, and AirPods charging pad in pocketable aluminum.', 'Power & Chargers', 'Native Union', 'active', '{"wattage":"15W Qi2 + 5W + 5W","foldable":true}'),
  ('prod_magsafe_battery', 't_apple_acc', 'AP-CHG-05', 'slim-magsafe-powerbank-5000mah', 'Slim MagSafe Battery Pack (5000mAh)', 'Snap-on anodized aluminum magnetic power bank with 15W wireless and 20W USB-C pass-through.', 'Power & Chargers', 'Metro Objects', 'active', '{"capacity":"5000mAh","magsafe":true}'),
  ('prod_tb4_cable', 't_apple_acc', 'AP-CBL-02', 'thunderbolt-4-pro-cable-18m', 'Thunderbolt 4 (USB-C) Pro Cable (1.8m)', 'Braided black Pro cable supporting 40Gb/s data transfer, 100W charging, and dual 6K Pro Display XDR.', 'Cables & Adapters', 'Apple', 'active', '{"speed":"40Gb/s","length":"1.8m"}'),
  ('prod_usbc_hub', 't_apple_acc', 'AP-CBL-03', 'usbc-digital-av-multiport-hub', 'USB-C Digital AV Multiport Adapter', 'Connect Mac or iPad to 4K 60Hz HDMI display, standard USB-A accessory, and 100W USB-C pass-through power.', 'Cables & Adapters', 'Apple', 'active', '{"ports":"HDMI 4K + USB-A + USB-C PD"}'),
  ('prod_magsafe3_cable', 't_apple_acc', 'AP-CBL-04', 'usbc-to-magsafe-3-cable-2m', 'USB-C to MagSafe 3 Braided Cable (2m)', 'Magnetic quick-release MacBook Air & Pro power cable with LED charge status indicator.', 'Cables & Adapters', 'Apple', 'active', '{"connector":"MagSafe 3","length":"2m"}'),
  ('prod_airpods_max_stand', 't_apple_acc', 'AP-AUD-02', 'airpods-max-smart-desk-stand', 'AirPods Max Smart Sleep Desk Stand', 'Weighted matte aluminum stand with built-in low-power sleep magnets and concealed USB-C dock.', 'Audio & AirPods', 'Metro Objects', 'active', '{"compatibility":"AirPods Max (Lightning & USB-C)"}'),
  ('prod_alpine_loop', 't_apple_acc', 'AP-WCH-02', 'alpine-loop-watch-ultra-band', 'Alpine Loop Band for Apple Watch Ultra', 'Rugged double-layer woven textile with corrosion-resistant titanium G-hook fastener.', 'Watch Bands', 'Apple', 'active', '{"material":"Woven Nylon + Titanium","sizes":"44mm / 45mm / 46mm / 49mm"}'),
  ('prod_ocean_band', 't_apple_acc', 'AP-WCH-03', 'ocean-band-apple-watch-49mm', 'Ocean Fluoroelastomer Watch Band', 'Molded high-performance elastomer with tubular geometry and titanium buckle for water & sport.', 'Watch Bands', 'Apple', 'active', '{"material":"Fluoroelastomer","sizes":"44mm / 45mm / 46mm / 49mm"}'),
  ('prod_pencil_sleeve', 't_apple_acc', 'AP-IPD-01', 'apple-pencil-pro-sleeve-tips', 'Apple Pencil Pro Grip Sleeve & Nib Kit', 'Ergonomic matte silicone sleeve supporting magnetic iPad Pro charging plus 4 precision replacement tips.', 'iPad & Mac', 'Metro Objects', 'active', '{"compatibility":"Apple Pencil Pro / 2nd Gen"}'),
  ('prod_ipad_stand', 't_apple_acc', 'AP-IPD-02', 'magnetic-floating-stand-ipad-pro', 'Magnetic Floating Stand for iPad Pro M4', '360° articulating CNC-machined aluminum magnetic desk stand that turns iPad Pro into a studio display.', 'iPad & Mac', 'Metro Objects', 'active', '{"material":"CNC Aluminum","compatibility":"iPad Pro 11 / 13"}'),
  ('prod_mac_riser', 't_apple_acc', 'AP-MAC-01', 'anodized-macbook-desk-riser', 'Anodized Aluminum MacBook Desk Riser', 'Minimalist ventilated laptop stand angled at 18° with silicone pads for MacBook Air & Pro.', 'iPad & Mac', 'Metro Objects', 'active', '{"compatibility":"MacBook Air & Pro 13–16"}'),
  ('prod_airtag_keyring', 't_apple_acc', 'AP-MAC-02', 'airtag-fine-leather-keyring', 'AirTag Fine Leather Key Ring', 'Hand-finished leather loop with brushed stainless steel ring engineered for snug AirTag fit.', 'iPad & Mac', 'Apple', 'active', '{"compatibility":"Apple AirTag"}'),
  ('prod_lens_ring', 't_apple_acc', 'AP-SCR-02', 'sapphire-camera-lens-protector', 'Sapphire Camera Lens Protector Ring', 'Individual aerospace aluminum & sapphire glass rings for iPhone 16 Pro / Pro Max triple camera.', 'Screen Protection', 'Belkin', 'active', '{"compatibility":"iPhone 16 Pro / Pro Max"}'),
  ('prod_ipad_matte', 't_apple_acc', 'AP-SCR-03', 'paper-feel-matte-ipad-film', 'Paper-Feel Matte Screen Film for iPad', 'Anti-glare textured Japanese PET film calibrated for Apple Pencil sketching and note-taking.', 'Screen Protection', 'Metro Objects', 'active', '{"compatibility":"iPad Pro M4 / iPad Air M2"}');

-- Variants
INSERT OR IGNORE INTO product_variants (id, tenant_id, product_id, sku, title, options_json, unit)
VALUES
  ('var_wallet_blk', 't_apple_acc', 'prod_magsafe_wallet', 'AP-CASE-03-BLK', 'Obsidian Black', '{"color":"Black"}', 'unit'),
  ('var_wallet_tan', 't_apple_acc', 'prod_magsafe_wallet', 'AP-CASE-03-TAN', 'Saddle Tan', '{"color":"Saddle Tan"}', 'unit'),
  ('var_gan_70w', 't_apple_acc', 'prod_gan_70w', 'AP-CHG-03-70W', '70W Dual GaN (India Plug)', '{"plug":"India Type-C/D"}', 'unit'),
  ('var_3in1_gry', 't_apple_acc', 'prod_3in1_stand', 'AP-CHG-04-GRY', 'Slate Grey Aluminum', '{"color":"Slate Grey"}', 'unit'),
  ('var_bat_5k', 't_apple_acc', 'prod_magsafe_battery', 'AP-CHG-05-5K', 'Space Black / 5000mAh', '{"capacity":"5000mAh"}', 'unit'),
  ('var_tb4_18m', 't_apple_acc', 'prod_tb4_cable', 'AP-CBL-02-18M', '1.8 Meter Braided', '{"length":"1.8m"}', 'unit'),
  ('var_hub_std', 't_apple_acc', 'prod_usbc_hub', 'AP-CBL-03-STD', 'Silver Multiport Hub', '{"color":"Silver"}', 'unit'),
  ('var_ms3_2m', 't_apple_acc', 'prod_magsafe3_cable', 'AP-CBL-04-2M', 'Midnight / 2 Meter', '{"color":"Midnight","length":"2m"}', 'unit'),
  ('var_apmax_slv', 't_apple_acc', 'prod_airpods_max_stand', 'AP-AUD-02-SLV', 'Silver Anodized', '{"color":"Silver"}', 'unit'),
  ('var_alpine_org', 't_apple_acc', 'prod_alpine_loop', 'AP-WCH-02-ORG', 'Terra Orange / 49mm', '{"color":"Orange","size":"49mm"}', 'unit'),
  ('var_alpine_olv', 't_apple_acc', 'prod_alpine_loop', 'AP-WCH-02-OLV', 'Olive Green / 45-49mm', '{"color":"Olive","size":"45-49mm"}', 'unit'),
  ('var_ocean_blk', 't_apple_acc', 'prod_ocean_band', 'AP-WCH-03-BLK', 'Midnight Black / 49mm', '{"color":"Black","size":"49mm"}', 'unit'),
  ('var_pencil_kit', 't_apple_acc', 'prod_pencil_sleeve', 'AP-IPD-01-KIT', 'Graphite Sleeve + 4 Tips', '{"color":"Graphite"}', 'unit'),
  ('var_ipad_11', 't_apple_acc', 'prod_ipad_stand', 'AP-IPD-02-11', '11-inch iPad Pro M4', '{"size":"11-inch"}', 'unit'),
  ('var_ipad_13', 't_apple_acc', 'prod_ipad_stand', 'AP-IPD-02-13', '13-inch iPad Pro M4', '{"size":"13-inch"}', 'unit'),
  ('var_mac_riser', 't_apple_acc', 'prod_mac_riser', 'AP-MAC-01-SLV', 'Space Grey Aluminum', '{"color":"Space Grey"}', 'unit'),
  ('var_airtag_mid', 't_apple_acc', 'prod_airtag_keyring', 'AP-MAC-02-MID', 'Midnight Leather', '{"color":"Midnight"}', 'unit'),
  ('var_lens_ti', 't_apple_acc', 'prod_lens_ring', 'AP-SCR-02-TI', 'Natural Titanium', '{"color":"Natural Titanium"}', 'unit'),
  ('var_ipad_film_11', 't_apple_acc', 'prod_ipad_matte', 'AP-SCR-03-11', '11-inch iPad Pro / Air', '{"size":"11-inch"}', 'unit'),
  ('var_ipad_film_13', 't_apple_acc', 'prod_ipad_matte', 'AP-SCR-03-13', '13-inch iPad Pro / Air', '{"size":"13-inch"}', 'unit');

-- Media
INSERT OR IGNORE INTO product_media (id, tenant_id, product_id, url, alt_text, sort_order)
VALUES
  ('med_9', 't_apple_acc', 'prod_magsafe_wallet', 'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=800&q=80', 'MagSafe Studio Wallet', 0),
  ('med_10', 't_apple_acc', 'prod_gan_70w', 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80', '70W GaN Fast USB-C Power Adapter', 0),
  ('med_11', 't_apple_acc', 'prod_3in1_stand', 'https://images.unsplash.com/photo-1615526675159-e248c3021d3f?auto=format&fit=crop&w=800&q=80', '3-in-1 Foldable MagSafe Travel Charger', 0),
  ('med_12', 't_apple_acc', 'prod_magsafe_battery', 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=800&q=80', 'Slim MagSafe Battery Pack', 0),
  ('med_13', 't_apple_acc', 'prod_tb4_cable', 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80', 'Thunderbolt 4 Pro Cable', 0),
  ('med_14', 't_apple_acc', 'prod_usbc_hub', 'https://images.unsplash.com/photo-1625723044792-44de16ccb4e9?auto=format&fit=crop&w=800&q=80', 'USB-C Digital AV Multiport Adapter', 0),
  ('med_15', 't_apple_acc', 'prod_magsafe3_cable', 'https://images.unsplash.com/photo-1587033411391-5d9e51cce126?auto=format&fit=crop&w=800&q=80', 'USB-C to MagSafe 3 Cable', 0),
  ('med_16', 't_apple_acc', 'prod_airpods_max_stand', 'https://images.unsplash.com/photo-1613040809024-b4ef7ba99bc3?auto=format&fit=crop&w=800&q=80', 'AirPods Max Smart Desk Stand', 0),
  ('med_17', 't_apple_acc', 'prod_alpine_loop', 'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?auto=format&fit=crop&w=800&q=80', 'Alpine Loop Watch Band', 0),
  ('med_18', 't_apple_acc', 'prod_ocean_band', 'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=800&q=80', 'Ocean Watch Band', 0),
  ('med_19', 't_apple_acc', 'prod_pencil_sleeve', 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=800&q=80', 'Apple Pencil Pro Sleeve', 0),
  ('med_20', 't_apple_acc', 'prod_ipad_stand', 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=800&q=80', 'Magnetic Floating Stand for iPad Pro', 0),
  ('med_21', 't_apple_acc', 'prod_mac_riser', 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80', 'Aluminum MacBook Desk Riser', 0),
  ('med_22', 't_apple_acc', 'prod_airtag_keyring', 'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=800&q=80', 'AirTag Fine Leather Key Ring', 0),
  ('med_23', 't_apple_acc', 'prod_lens_ring', 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80', 'Sapphire Camera Lens Protector', 0),
  ('med_24', 't_apple_acc', 'prod_ipad_matte', 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=800&q=80', 'Paper-Feel Matte iPad Screen Film', 0);

-- Prices (INR paise)
INSERT OR IGNORE INTO prices (id, tenant_id, price_list_id, variant_id, price_minor, list_price_minor, currency)
VALUES
  ('pr_11', 't_apple_acc', 'pl_apple_inr', 'var_wallet_blk', 249900, 329900, 'INR'),
  ('pr_12', 't_apple_acc', 'pl_apple_inr', 'var_wallet_tan', 249900, 329900, 'INR'),
  ('pr_13', 't_apple_acc', 'pl_apple_inr', 'var_gan_70w', 549900, 580000, 'INR'),
  ('pr_14', 't_apple_acc', 'pl_apple_inr', 'var_3in1_gry', 899900, 1099900, 'INR'),
  ('pr_15', 't_apple_acc', 'pl_apple_inr', 'var_bat_5k', 449900, 549900, 'INR'),
  ('pr_16', 't_apple_acc', 'pl_apple_inr', 'var_tb4_18m', 990000, 1190000, 'INR'),
  ('pr_17', 't_apple_acc', 'pl_apple_inr', 'var_hub_std', 590000, 690000, 'INR'),
  ('pr_18', 't_apple_acc', 'pl_apple_inr', 'var_ms3_2m', 449900, 490000, 'INR'),
  ('pr_19', 't_apple_acc', 'pl_apple_inr', 'var_apmax_slv', 349900, 449900, 'INR'),
  ('pr_20', 't_apple_acc', 'pl_apple_inr', 'var_alpine_org', 799900, 950000, 'INR'),
  ('pr_21', 't_apple_acc', 'pl_apple_inr', 'var_alpine_olv', 799900, 950000, 'INR'),
  ('pr_22', 't_apple_acc', 'pl_apple_inr', 'var_ocean_blk', 799900, 950000, 'INR'),
  ('pr_23', 't_apple_acc', 'pl_apple_inr', 'var_pencil_kit', 129900, 179900, 'INR'),
  ('pr_24', 't_apple_acc', 'pl_apple_inr', 'var_ipad_11', 649900, 799900, 'INR'),
  ('pr_25', 't_apple_acc', 'pl_apple_inr', 'var_ipad_13', 749900, 899900, 'INR'),
  ('pr_26', 't_apple_acc', 'pl_apple_inr', 'var_mac_riser', 329900, 429900, 'INR'),
  ('pr_27', 't_apple_acc', 'pl_apple_inr', 'var_airtag_mid', 299900, 390000, 'INR'),
  ('pr_28', 't_apple_acc', 'pl_apple_inr', 'var_lens_ti', 149900, 199900, 'INR'),
  ('pr_29', 't_apple_acc', 'pl_apple_inr', 'var_ipad_film_11', 169900, 219900, 'INR'),
  ('pr_30', 't_apple_acc', 'pl_apple_inr', 'var_ipad_film_13', 189900, 249900, 'INR');

-- Inventory Balances
INSERT OR IGNORE INTO inventory_balances (id, tenant_id, location_id, variant_id, on_hand, reserved, safety_stock)
VALUES
  ('inv_11', 't_apple_acc', 'loc_apple_blr', 'var_wallet_blk', 24, 0, 2),
  ('inv_12', 't_apple_acc', 'loc_apple_blr', 'var_wallet_tan', 18, 0, 2),
  ('inv_13', 't_apple_acc', 'loc_apple_blr', 'var_gan_70w', 20, 0, 2),
  ('inv_14', 't_apple_acc', 'loc_apple_blr', 'var_3in1_gry', 14, 0, 1),
  ('inv_15', 't_apple_acc', 'loc_apple_blr', 'var_bat_5k', 22, 0, 2),
  ('inv_16', 't_apple_acc', 'loc_apple_blr', 'var_tb4_18m', 15, 0, 2),
  ('inv_17', 't_apple_acc', 'loc_apple_blr', 'var_hub_std', 16, 0, 2),
  ('inv_18', 't_apple_acc', 'loc_apple_blr', 'var_ms3_2m', 25, 0, 2),
  ('inv_19', 't_apple_acc', 'loc_apple_blr', 'var_apmax_slv', 10, 0, 1),
  ('inv_20', 't_apple_acc', 'loc_apple_blr', 'var_alpine_org', 12, 0, 1),
  ('inv_21', 't_apple_acc', 'loc_apple_blr', 'var_alpine_olv', 14, 0, 1),
  ('inv_22', 't_apple_acc', 'loc_apple_blr', 'var_ocean_blk', 16, 0, 1),
  ('inv_23', 't_apple_acc', 'loc_apple_blr', 'var_pencil_kit', 30, 0, 3),
  ('inv_24', 't_apple_acc', 'loc_apple_blr', 'var_ipad_11', 12, 0, 1),
  ('inv_25', 't_apple_acc', 'loc_apple_blr', 'var_ipad_13', 9, 0, 1),
  ('inv_26', 't_apple_acc', 'loc_apple_blr', 'var_mac_riser', 18, 0, 2),
  ('inv_27', 't_apple_acc', 'loc_apple_blr', 'var_airtag_mid', 28, 0, 2),
  ('inv_28', 't_apple_acc', 'loc_apple_blr', 'var_lens_ti', 40, 0, 3),
  ('inv_29', 't_apple_acc', 'loc_apple_blr', 'var_ipad_film_11', 25, 0, 2),
  ('inv_30', 't_apple_acc', 'loc_apple_blr', 'var_ipad_film_13', 20, 0, 2);

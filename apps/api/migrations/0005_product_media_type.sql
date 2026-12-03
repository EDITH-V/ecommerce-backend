-- Migration 0005: Support image & video media_type on product_media (max 5 images, max 1 video enforced by API)
ALTER TABLE product_media ADD COLUMN media_type TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video'));

-- Add extra gallery images for featured Apple accessories (still <= 5 images per product)
INSERT OR IGNORE INTO product_media (id, tenant_id, product_id, url, alt_text, sort_order, media_type)
VALUES
  ('med_1b', 't_apple_acc', 'prod_magsafe_case', 'https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?auto=format&fit=crop&w=800&q=80', 'MagSafe Silicone Case Side Profile', 1, 'image'),
  ('med_1c', 't_apple_acc', 'prod_magsafe_case', 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80', 'MagSafe Silicone Case Camera Control', 2, 'image'),
  ('med_3b', 't_apple_acc', 'prod_usbc_cable', 'https://images.unsplash.com/photo-1587033411391-5d9e51cce126?auto=format&fit=crop&w=800&q=80', '240W USB-C Woven Detail', 1, 'image'),
  ('med_7b', 't_apple_acc', 'prod_watch_band', 'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?auto=format&fit=crop&w=800&q=80', 'Titanium Milanese Loop Clasp', 1, 'image');

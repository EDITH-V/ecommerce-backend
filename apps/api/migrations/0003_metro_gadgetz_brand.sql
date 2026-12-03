-- Update pilot tenant t_apple_acc to Metro Gadgetz — The Apple Expert (Thillai Nagar, Trichy)
UPDATE tenants
SET name = 'Metro Gadgetz — The Apple Expert'
WHERE id = 't_apple_acc';

UPDATE tenant_config_revisions
SET config_json = '{"schemaVersion":"1.0","tenant":{"slug":"apple-accessories","name":"Metro Gadgetz — The Apple Expert","domains":["apple-accessories.local","localhost"],"locales":["en-IN"],"defaultLocale":"en-IN","currencies":["INR"],"defaultCurrency":"INR"},"storefront":{"theme":"metro-dark@1.0.0","brandColor":"#0a0a0a","accentColor":"#d8ff3c","tagline":"The Apple Expert of Trichy · MagSafe, USB-C, Watch & AirPods Accessories","allowDiscountDisplay":true},"commerce":{"guestCheckout":true,"cartReservation":false,"reservationTtlSeconds":900,"pricePolicy":"standard-v1","promotionPolicy":"standard-v1","inventoryPolicy":"location-available-to-promise-v1","fulfillmentModes":["delivery","pickup"],"taxRateBps":1800,"flatShippingMinor":9900,"freeShippingThresholdMinor":199900},"integrations":{"paymentProvider":"sandbox-razorpay","taxProvider":"configured-policy","inventorySource":"platform-ledger","corsOrigins":["*"]}}'
WHERE id = 'tcr_apple_1';
